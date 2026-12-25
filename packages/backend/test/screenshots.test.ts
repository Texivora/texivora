import {
  type Component,
  createPageDocument,
  expandCopies,
  type PageDocument,
} from '@texivora/kernel';
import { Effect, Layer } from 'effect';
import { expect, it, vi } from 'vite-plus/test';
import { PageBrowser } from '../src/screenshots/browser';
import {
  describeProblems,
  readReport,
  type ScreenshotReport,
} from '../src/screenshots/report';
import { reportId } from '../src/screenshots/script';
import { Execution } from '../src/services/execution';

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

function markup(report: string) {
  return `<body><p>"${reportId}"</p><script type="application/json" id="${reportId}">${report}</script></body>`;
}

it('reads what a page reports about itself', () => {
  expect(readReport(markup(JSON.stringify(sound)))).toEqual(sound);
  // The page could not check itself, or something else is in its place.
  expect(readReport(markup('null'))).toBeUndefined();
  expect(readReport(markup('{"width":"wide"}'))).toBeUndefined();
  expect(readReport('<body></body>')).toBeUndefined();
});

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

it('takes no screenshot without a hosted browser', async () => {
  const diagnostic = vi.fn();
  const error = await PageBrowser.use((browser) =>
    browser.photograph('<p>', { width: 1, height: 1, mobile: false }),
  ).pipe(
    Effect.provide(
      Layer.mergeAll(
        PageBrowser.layer(undefined),
        Layer.succeed(Execution, {
          id: 'test',
          headers: new Headers(),
          logger: { diagnostic, domainsUnavailable: vi.fn() },
        }),
      ),
    ),
    Effect.flip,
    Effect.runPromise,
  );
  expect(error).toMatchObject({ code: 'screenshot_failed' });
  expect(error.message).toContain('not set up');
  // Nothing failed, so there is nothing to look into.
  expect(diagnostic).not.toHaveBeenCalled();
});
