import type { PageDocument, PageNode } from '@texivora/kernel';
import { z } from 'zod';
import { quoted } from '../agents/outline';
import { reportId } from './script';

const place = z.int().min(0);
const problem = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('wide'), element: place }),
  z.strictObject({ kind: z.literal('cut'), element: place }),
  z.strictObject({ kind: z.literal('spill'), element: place }),
  z.strictObject({ kind: z.literal('overlap'), element: place, other: place }),
  z.strictObject({
    kind: z.literal('contrast'),
    element: place,
    ratio: z.number(),
    needed: z.number(),
  }),
]);

/** What the page said about itself, in its own pixels. */
export const screenshotReport = z.strictObject({
  width: z.number(),
  /** Wider than `width` when the page scrolls sideways. */
  fullWidth: z.number(),
  height: z.number(),
  /** The part of the page the screenshot has. */
  from: z.number(),
  to: z.number(),
  problems: z.array(problem),
});

export type ScreenshotReport = z.infer<typeof screenshotReport>;

/** How many elements one warning names. */
const namedElements = 8;
/** How much of an element's words a warning shows. */
const shownWords = 40;

const reportStart = `<script type="application/json" id="${reportId}">`;

/** The report in a page's markup, which is its last one. */
export function readReport(html: string): ScreenshotReport | undefined {
  const start = html.lastIndexOf(reportStart);

  if (start < 0) {
    return undefined;
  }

  const text = html.slice(
    start + reportStart.length,
    html.indexOf('</script>', start),
  );
  const report = screenshotReport.safeParse(JSON.parse(text));

  return report.success ? report.data : undefined;
}

/**
 * The saved element a drawn one comes from. What copies and lists draw has the
 * ID of the element it is in, then a dash and more.
 */
function savedId(drawn: string, saved: PageDocument) {
  return saved.nodes
    .map(({ id }) => id)
    .filter((id) => drawn === id || drawn.startsWith(`${id}-`))
    .sort((one, other) => other.length - one.length)[0];
}

function describe(node: PageNode, id: string) {
  const words = 'text' in node && node.text.trim();
  const shown = words
    ? quoted(words, shownWords)
    : node.name && `“${node.name}”`;

  return shown ? `${shown} (${id})` : id;
}

/**
 * What to look at in a screenshot, in words for an agent. Elements have the
 * IDs an outline of the saved page has.
 */
export function describeProblems(
  { width, fullWidth, problems }: ScreenshotReport,
  drawn: PageDocument,
  saved: PageDocument,
) {
  function name(index: number) {
    const node = drawn.nodes[index];
    const id = node && savedId(node.id, saved);

    return node && id ? describe(node, id) : 'an element';
  }

  /** The elements of each problem of one kind, with how often each has it. */
  function list<Kind extends ScreenshotReport['problems'][number]['kind']>(
    kind: Kind,
    describeOne: (
      problem: Extract<ScreenshotReport['problems'][number], { kind: Kind }>,
    ) => string,
  ) {
    const times = new Map<string, number>();

    for (const item of problems) {
      if (item.kind === kind) {
        const text = describeOne(item as Parameters<typeof describeOne>[0]);
        times.set(text, (times.get(text) ?? 0) + 1);
      }
    }

    const texts = [...times].map(([text, count]) =>
      count > 1 ? `${text}, ${count} times` : text,
    );
    const more = texts.length - namedElements;

    return [
      ...texts.slice(0, namedElements),
      ...(more > 0 ? [`and ${more} more`] : []),
    ].join('; ');
  }

  const wide = list('wide', ({ element }) => name(element));
  const cut = list('cut', ({ element }) => name(element));
  const spill = list('spill', ({ element }) => name(element));
  const overlap = list(
    'overlap',
    ({ element, other }) => `${name(element)} and ${name(other)}`,
  );
  const contrast = list(
    'contrast',
    ({ element, ratio, needed }) =>
      `${name(element)} has ${ratio.toFixed(2)}:1 and needs ${needed}:1`,
  );

  return [
    fullWidth > width + 1 &&
      `The page is ${Math.round(fullWidth)} pixels wide on a screen of ${Math.round(width)}, so it scrolls sideways${wide ? `. What sticks out: ${wide}` : ''}.`,
    cut && `Text is cut off: ${cut}.`,
    spill && `Text runs out of its box: ${spill}.`,
    overlap && `Text is on top of other text: ${overlap}.`,
    contrast && `Text is hard to read on what is behind it: ${contrast}.`,
  ].filter((warning) => typeof warning === 'string' && warning !== '');
}
