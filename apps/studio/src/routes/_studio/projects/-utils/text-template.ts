import type { PageNode, TextTemplate, ValueLink } from '@texivora/kernel';

/** The most words and values one text holds. */
export const templateParts = 40;

/** Words or one linked value of a text. */
export type TemplatePart = string | ValueLink;

/** An element whose words can link values. */
export type WordedNode = Extract<PageNode, { type: 'text' | 'rectangle' }>;

/** Where the caret was in a text when its editing ended. */
export type TemplateCaret = {
  nodeId: string;
  before: TemplatePart[];
  after: TemplatePart[];
};

/** Joins neighbouring words and drops empty ones, as a template is stored. */
export function tidyTemplate(parts: TemplatePart[]) {
  const tidy: TemplatePart[] = [];

  for (const part of parts) {
    const last = tidy.at(-1);

    if (part === '') {
      continue;
    }

    if (typeof part === 'string' && typeof last === 'string') {
      tidy[tidy.length - 1] = `${last}${part}`;
      continue;
    }

    tidy.push(part);
  }

  return tidy;
}

function sameTemplate(left: TemplatePart[], right: TemplatePart[]) {
  return (
    JSON.stringify(tidyTemplate(left)) === JSON.stringify(tidyTemplate(right))
  );
}

/** What a text is edited as: its words and linked values, or only its words. */
export function editedTemplate(node: WordedNode): TemplatePart[] {
  return node.links?.text ?? (node.text ? [node.text] : []);
}

/**
 * Puts a value where the caret last was in this text, while the text is
 * still as it was then; otherwise after its words. Nothing, when the text
 * would hold more than `templateParts` words and values.
 */
export function insertValue(
  node: WordedNode,
  link: ValueLink,
  caret: TemplateCaret | null,
) {
  const current = editedTemplate(node);

  const parts =
    caret?.nodeId === node.id &&
    sameTemplate([...caret.before, ...caret.after], current)
      ? [...caret.before, link, ...caret.after]
      : [...current, link];

  return tidyTemplate(parts).length > templateParts
    ? undefined
    : withTemplate(node, parts);
}

/**
 * A text's next content. While it links a value it is a template, and its own
 * words stay as they are for Placeholders; with no value left, its words are
 * its own again.
 */
export function withTemplate<Node extends WordedNode>(
  node: Node,
  parts: TemplatePart[],
): Node {
  const tidy = tidyTemplate(parts).map((part) =>
    typeof part === 'string' ? part.slice(0, 2000) : part,
  );
  const { links: current, ...rest } = node;
  const { text: _, ...links } = current ?? {};

  if (tidy.some((part) => typeof part !== 'string')) {
    return {
      ...node,
      links: { ...links, text: tidy as TextTemplate },
    };
  }

  return {
    ...rest,
    text: tidy.join('').slice(0, 2000),
    ...(Object.keys(links).length > 0 && { links }),
  } as Node;
}

/** Keeps each linked value as the words it shows now, and links nothing. */
export function unlinkTemplate<Node extends WordedNode>(
  node: Node,
  words: (link: ValueLink) => string | undefined,
) {
  return withTemplate(
    node,
    editedTemplate(node).map((part) =>
      typeof part === 'string' ? part : (words(part) ?? ''),
    ),
  );
}
