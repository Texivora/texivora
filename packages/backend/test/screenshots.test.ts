import {
  type Component,
  createPageDocument,
  expandCopies,
  type PageDocument,
} from '@texivora/kernel';
import { Effect, Layer } from 'effect';
import { expect, it, vi } from 'vite-plus/test';
import { type BrowserBinding, PageBrowser } from '../src/screenshots/browser';
import {
  describeProblems,
  type ScreenshotReport,
} from '../src/screenshots/report';
import { Execution } from '../src/services/execution';

const { launch } = vi.hoisted(() => ({ launch: vi.fn() }));
vi.mock('@cloudflare/puppeteer', () => ({ default: { launch } }));

const card = '30000000-0000-4000-8000-000000000001';
const hug = { width: { mode: 'hug' }, height: { mode: 'hug' } } as const;
const sound: ScreenshotReport = {
  width: 393,
  fullWidth: 393,
  height: 900,
  from: 0,
  to: 900,
  problems: [],
};

function text(id: string, parentId: string, words: string) {
  return {
    id,
    parentId,
    type: 'text' as const,
    variant: 'paragraph' as const,
    text: words,
    ...hug,
  };
}

function pageWith(...nodes: PageDocument['nodes']) {
  const page = createPageDocument();

  return { ...page, nodes: [...page.nodes, ...nodes] };
}

it('names a problem in a copy by the copy that the saved page has', () => {
  const saved = pageWith(
    ...['one', 'two'].map((id) => ({
      id,
      parentId: 'root',
      type: 'component' as const,
      component: card,
      props: {},
      ...hug,
    })),
  );
  const component: Component = {
    id: card,
    name: 'Card',
    scope: { apps: [] },
    design: pageWith(text('title', 'root', 'Same words')),
    props: [],
  };
  const drawn = expandCopies(saved, [component]);
  const titles = drawn.nodes.flatMap((node, index) =>
    'text' in node && node.text === 'Same words' ? [index] : [],
  );
  expect(titles).toHaveLength(2);

  expect(
    describeProblems(
      {
        ...sound,
        problems: [titles[0]!, titles[1]!, titles[1]!].map((element) => ({
          kind: 'cut' as const,
          element,
        })),
      },
      drawn,
      saved,
    ),
  ).toEqual([
    'Text is cut off: "Same words" (one); "Same words" (two), 2 times.',
  ]);
});

it('names only the first of many problems', () => {
  const page = pageWith(
    ...Array.from({ length: 11 }, (_, index) =>
      text(`t${index}`, 'root', `Text ${index}`),
    ),
  );
  const [warning] = describeProblems(
    {
      ...sound,
      problems: Array.from({ length: 11 }, (_, index) => ({
        kind: 'spill' as const,
        element: index + 1,
      })),
    },
    page,
    page,
  );
  expect(warning).toContain('"Text 7" (t7); and 3 more.');
  expect(warning).not.toContain('t8');
});

/** Asks for pictures, and gives the reason when there are none. */
function photograph(binding: BrowserBinding | undefined, diagnostic = vi.fn()) {
  return PageBrowser.use((browser) =>
    browser.photograph({ html: '<p>', images: [], screens: [], from: 0 }),
  ).pipe(
    Effect.provide(
      Layer.mergeAll(
        PageBrowser.layer(binding),
        Layer.succeed(Execution, {
          id: 'test',
          headers: new Headers(),
          logger: { diagnostic, domainsUnavailable: vi.fn() },
        }),
      ),
    ),
    Effect.match({
      onFailure: ({ message }) => message,
      onSuccess: (all) => all,
    }),
    Effect.runPromise,
  );
}

it('takes no screenshot without a hosted browser', async () => {
  const diagnostic = vi.fn();
  expect(await photograph(undefined, diagnostic)).toContain('not set up');
  // Nothing failed, so there is nothing to look into.
  expect(diagnostic).not.toHaveBeenCalled();
});

it('does not wait for a browser that hangs, and closes it once it is there', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  const never = new Promise<never>(() => {});
  const page = {
    setOfflineMode: vi.fn(),
    setContent: vi.fn(),
    evaluate: vi.fn(),
    createCDPSession: vi.fn(),
  };
  const browser = { pages: async () => [page], close: vi.fn(() => never) };

  let open = (_opened: typeof browser) => {};

  launch.mockReturnValueOnce(
    new Promise((resolve) => {
      open = resolve;
    }),
  );
  const late = photograph({ fetch: vi.fn() });
  await vi.advanceTimersByTimeAsync(60_000);
  expect(await late).toContain('could not be taken');
  open(browser);
  await vi.advanceTimersByTimeAsync(0);
  expect(browser.close).toHaveBeenCalledOnce();

  // Pictures that are taken are not lost to a browser that does not close.
  launch.mockResolvedValueOnce(browser);
  const taken = photograph({ fetch: vi.fn() });
  await vi.advanceTimersByTimeAsync(60_000);
  expect(await taken).toEqual([]);
  vi.useRealTimers();
});
