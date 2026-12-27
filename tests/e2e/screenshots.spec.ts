import { expect, type Page, test } from '@playwright/test';
import { screenshotPage } from '../../packages/backend/src/screenshots/page';
import {
  describeProblems,
  readReport,
} from '../../packages/backend/src/screenshots/report';
import { reportId } from '../../packages/backend/src/screenshots/script';
import {
  type PageDocument,
  pageDocument,
  pageFrames,
  starterTheme,
} from '../../packages/kernel/src/index';

const photo = '10000000-0000-4000-8000-000000000001';
const screens = [pageFrames.phone, pageFrames.tablet, pageFrames.laptop];
const none = { top: 0, right: 0, bottom: 0, left: 0 };
const around = (value: number) => ({
  top: value,
  right: value,
  bottom: value,
  left: value,
});
const layout = {
  direction: 'vertical',
  gap: 0,
  padding: none,
  align: 'stretch',
  justify: 'start',
  wrap: false,
};
const sentence =
  'We build websites for people who would rather be doing something else. ';

function box(id: string, parentId: string, more: object = {}) {
  return {
    id,
    parentId,
    type: 'rectangle',
    text: '',
    width: { mode: 'fill' },
    height: { mode: 'hug' },
    layout,
    ...more,
  };
}

function text(id: string, parentId: string, words: string, more: object = {}) {
  return {
    id,
    parentId,
    type: 'text',
    variant: 'paragraph',
    text: words,
    width: { mode: 'fill' },
    height: { mode: 'hug' },
    ...more,
  };
}

function image(id: string, parentId: string, height: number) {
  return {
    id,
    parentId,
    type: 'image',
    assetId: photo,
    alt: '',
    fit: 'cover',
    width: { mode: 'fill' },
    height: { mode: 'fixed', value: height },
  };
}

function placed(x: number, y: number) {
  return {
    width: { mode: 'fixed', value: 250 },
    position: {
      mode: 'absolute',
      x,
      y,
      horizontal: 'left',
      vertical: 'top',
    },
  };
}

function documentOf(nodes: object[], gap = 0) {
  return pageDocument.parse({
    version: 24,
    nodes: [
      {
        ...box('root', ''),
        parentId: null,
        width: { mode: 'fixed', value: 1440 },
        height: { mode: 'hug', min: 1024 },
        layout: { ...layout, gap },
      },
      ...nodes,
    ],
  });
}

/** Opens a page as the hosted browser does, and reads what it reports. */
async function open(
  page: Page,
  document: PageDocument,
  screen: { width: number; height: number },
  from = 0,
) {
  await page.setViewportSize(screen);
  await page.setContent(
    screenshotPage({
      name: 'Acme',
      description: '',
      theme: { ...starterTheme(), colorScheme: 'light' },
      base: 'expanded',
      page: { id: 'home', name: 'Home', slug: '', document },
      images: [
        {
          id: photo,
          file: {
            type: 'image/svg+xml',
            data: btoa(
              '<svg xmlns="http://www.w3.org/2000/svg" width="60" height="30"/>',
            ),
          },
        },
      ],
      from,
    }),
  );
  await page.locator(`#${reportId}`).waitFor({ state: 'attached' });
  const report = readReport(await page.content());

  if (!report) {
    throw new Error('The page did not report.');
  }

  return {
    ...report,
    warnings: describeProblems(report, document, document),
  };
}

/** The size of a picture of the whole page, as the hosted browser takes it. */
function shownSize(page: Page) {
  return page.evaluate(() => {
    const { scrollWidth, scrollHeight } = document.documentElement;

    return { width: scrollWidth, height: scrollHeight };
  });
}

test('a screenshot finds nothing wrong with a sound page', async ({ page }) => {
  const document = documentOf([
    box('header', 'root', {
      sticky: { top: 0 },
      layout: {
        ...layout,
        direction: 'horizontal',
        gap: 24,
        padding: around(16),
        align: 'center',
      },
      appearance: { fill: { token: 'tok_color_background' } },
    }),
    text('logo', 'header', 'Acme'),
    box('button', 'header', {
      text: 'Get started',
      width: { mode: 'hug' },
      layout: { ...layout, padding: around(12) },
      appearance: {
        fill: { token: 'tok_color_primary' },
        color: { token: 'tok_color_onPrimary' },
      },
    }),
    // Letters are taller than lines this tight.
    text('headline', 'root', 'Two lines on any screen '.repeat(4).trim(), {
      variant: 'heading',
      appearance: { fontSize: 56, lineHeight: 1 },
    }),
    text('below', 'root', 'Right below it'),
    // White words on an image could be fine, so they are not a problem.
    box('hero', 'root', {
      layout: { ...layout, direction: 'free' },
      height: { mode: 'fixed', value: 300 },
    }),
    image('picture', 'hero', 300),
    text('over', 'hero', 'On a picture', {
      ...placed(20, 20),
      appearance: { color: '#ffffff' },
    }),
    box('grid', 'root', {
      layout: {
        ...layout,
        direction: 'horizontal',
        columns: 3,
        gap: 24,
        padding: around(32),
      },
    }),
    ...['one', 'two', 'three'].flatMap((id) => [
      box(id, 'grid', { layout: { ...layout, padding: around(16) } }),
      text(`${id}-text`, id, sentence.repeat(3).trim()),
    ]),
    // What scrolls sideways has more than it shows, and does not widen the page.
    box('strip', 'root', {
      layout: {
        ...layout,
        direction: 'horizontal',
        gap: 16,
        oneLine: true,
        columns: 3,
        scroll: true,
      },
    }),
    ...Array.from({ length: 8 }, (_, index) =>
      text(`slide-${index}`, 'strip', sentence.trim()),
    ),
    // Only the boxes of these overlap, and not their words.
    box('labels', 'root', {
      layout: { ...layout, direction: 'free' },
      height: { mode: 'fixed', value: 80 },
    }),
    text('left', 'labels', 'Left', placed(20, 20)),
    text('right', 'labels', 'Right', placed(120, 20)),
    box('footer', 'root', { appearance: { fill: '#0f172a' } }),
    text('small', 'footer', 'All rights reserved', {
      appearance: { color: '#ffffff' },
    }),
  ]);

  for (const screen of screens) {
    expect(await open(page, document, screen)).toMatchObject({
      width: screen.width,
      fullWidth: screen.width,
      warnings: [],
    });
  }
});

test('a screenshot says what is wrong with a page, and where', async ({
  page,
}) => {
  const long = sentence.repeat(20).trim();
  const document = documentOf(
    [
      box('card', 'root', { height: { mode: 'fixed', value: 60 } }),
      text('long', 'card', long),
      text('low', 'root', long, { height: { mode: 'fixed', value: 30 } }),
      box('window', 'root', {
        height: { mode: 'fixed', value: 60 },
        layout: { ...layout, clip: true },
      }),
      text('hidden-part', 'window', long),
      box('free', 'root', {
        height: { mode: 'fixed', value: 100 },
        layout: { ...layout, direction: 'free' },
      }),
      text('under', 'free', 'Placed by hand', placed(20, 20)),
      text('on-top', 'free', 'So was this one', placed(40, 24)),
      box('light', 'root', { appearance: { fill: '#e0f2fe' } }),
      text('faint', 'light', 'Hard to read', {
        appearance: { color: '#a8c5d6' },
      }),
      box('banner', 'root', {
        name: 'Banner',
        width: { mode: 'fixed', value: 2000 },
        height: { mode: 'fixed', value: 40 },
      }),
    ],
    200,
  );
  const { warnings, height } = await open(page, document, pageFrames.laptop);
  // All of it is shown, on a picture that is as wide as the screen.
  expect(height).toBeLessThan(1600);
  expect(await shownSize(page)).toEqual({ width: 1280, height });

  expect(warnings).toEqual([
    'The page is 2000 pixels wide on a screen of 1280, so it scrolls sideways. What sticks out: “Banner” (banner).',
    expect.stringMatching(/^Text is cut off: [^;]* \(hidden-part\)\.$/),
    expect.stringMatching(
      /^Text runs out of its box: [^;]* \(long\); [^;]* \(low\)\.$/,
    ),
    'Text is on top of other text: "Placed by hand" (under) and "So was this one" (on-top).',
    'Text is hard to read on what is behind it: "Hard to read" (faint) has 1.57:1 and needs 4.5:1.',
  ]);
});

test('a screenshot has the part of the page that was asked for', async ({
  page,
}) => {
  const document = documentOf([
    image('top', 'root', 1800),
    text('middle', 'root', 'Halfway'),
    image('bottom', 'root', 1800),
  ]);
  const screen = pageFrames.phone;
  const middle = page.getByText('Halfway');

  const first = await open(page, document, screen);
  expect(first).toMatchObject({ from: 0, to: 1600 });
  expect(await shownSize(page)).toEqual({ width: 393, height: 1600 });

  const second = await open(page, document, screen, first.to);
  expect(second).toMatchObject({ from: 1600, to: 3200, height: first.height });
  expect(await shownSize(page)).toEqual({ width: 393, height: 1600 });
  expect((await middle.boundingBox())?.y).toBe(200);

  // The last part is never less than a screen, so it says where it starts.
  const last = await open(page, document, screen, 100_000);
  expect(last).toMatchObject({
    from: first.height - screen.height,
    to: first.height,
  });

  // The images are inside the page, as it can load nothing.
  const sources = await page
    .locator('img')
    .evaluateAll((images: HTMLImageElement[]) =>
      images.map(({ src, naturalWidth }) => [src.slice(0, 5), naturalWidth]),
    );
  expect(sources).toEqual([
    ['blob:', 60],
    ['blob:', 60],
  ]);
});
