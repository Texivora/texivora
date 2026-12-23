import {
  type ComponentProp,
  componentKey,
  isPropLink,
  type PageNode,
  type PropLink,
  type TextTemplate,
  type ValueLink,
} from '@texivora/kernel';

/** The most words and values one text holds. */
export const templateParts = 40;

/** Words, one linked value or one prop of a text. */
export type TemplatePart = string | ValueLink | PropLink;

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
  link: ValueLink | PropLink,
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
  words: (link: ValueLink | PropLink) => string | undefined,
) {
  return withTemplate(
    node,
    editedTemplate(node).map((part) =>
      typeof part === 'string' ? part : (words(part) ?? ''),
    ),
  );
}

/** A text as typed: its words, with each prop as `{Name}`. */
export function templateSource(
  parts: TemplatePart[],
  props: readonly ComponentProp[],
) {
  return parts
    .map((part) =>
      typeof part === 'string'
        ? part
        : isPropLink(part)
          ? `{${props.find((prop) => prop.id === part.prop)?.name ?? 'Missing prop'}}`
          : '',
    )
    .join('');
}

/** Words with each `{Name}` of a prop that can be text as that prop. */
export function readProps(
  words: string,
  props: readonly ComponentProp[],
  previous: TemplatePart[] = [],
): TemplatePart[] {
  const known = previous.filter(isPropLink);

  return words.split(/(\{[^{}]+\})/).map((piece) => {
    const prop =
      piece.startsWith('{') &&
      piece.endsWith('}') &&
      props.find(
        (item) =>
          (item.kind === undefined || item.kind === 'text') &&
          componentKey(item.name) === componentKey(piece.slice(1, -1)),
      );

    if (!prop) {
      return piece;
    }

    const at = known.findIndex((part) => part.prop === prop.id);

    // A prop that was there keeps how it is shown.
    return at === -1 ? { prop: prop.id } : known.splice(at, 1)[0]!;
  });
}

/** An element without a prop in its text. Emptied, it has its own words. */
export function withoutProp<Node extends PageNode>(
  node: Node,
  id: string,
): Node {
  if (
    (node.type !== 'text' && node.type !== 'rectangle') ||
    !node.links?.text?.some((part) => isPropLink(part) && part.prop === id)
  ) {
    return node;
  }

  const parts = node.links.text.filter(
    (part) => !isPropLink(part) || part.prop !== id,
  );
  const next = withTemplate<WordedNode>(node, parts);

  return (parts.length > 0 ? next : { ...next, text: node.text }) as Node;
}

/**
 * An element that shows a prop in its text: after the props already there, or
 * in place of its own words, which stay for when the prop has no value.
 */
export function withTextProp(node: PageNode, id: string): PageNode {
  if (node.type !== 'text' && node.type !== 'rectangle') {
    return node;
  }

  return withTemplate<WordedNode>(node, [
    ...(node.links?.text ?? []),
    { prop: id },
  ]);
}
