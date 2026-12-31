import {
  type ComponentProp,
  componentKey,
  isPropLink,
  isWordLink,
  type PageNode,
  type PropLink,
  type TextTemplate,
  type ValueLink,
  type ValueSource,
  type WordLink,
} from '@texivora/kernel';
import diff from 'fast-diff';

/** The most words and values one text holds. */
export const templateParts = 40;

/** Words, a link, a prop, or a value from data or a plugin in a text. */
export type TemplatePart =
  | string
  | WordLink
  | ValueLink
  | PropLink
  | ValueSource;

/** An element whose words can link values. */
export type WordedNode = Extract<PageNode, { type: 'text' | 'rectangle' }>;

/** Where the caret was in a text when its editing ended. */
export type TemplateCaret = {
  nodeId: string;
  before: TemplatePart[];
  after: TemplatePart[];
};

function sameAction(left: WordLink, right: WordLink) {
  return JSON.stringify(left.action) === JSON.stringify(right.action);
}

/**
 * Joins neighbouring words, and links that lead to the same place, and drops
 * empty ones, as a template is stored.
 */
export function tidyTemplate(parts: TemplatePart[]) {
  const tidy: TemplatePart[] = [];

  for (const part of parts) {
    const last = tidy.at(-1);

    if (part === '' || (isWordLink(part) && part.words === '')) {
      continue;
    }

    if (isWordLink(part) && isWordLink(last) && sameAction(part, last)) {
      tidy[tidy.length - 1] = { ...last, words: `${last.words}${part.words}` };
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
  link: ValueLink | PropLink | ValueSource,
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

/** A piece no longer than one may be. */
function shortened(part: TemplatePart): TemplatePart {
  if (typeof part === 'string') {
    return part.slice(0, 2000);
  }

  return isWordLink(part)
    ? { ...part, words: part.words.slice(0, 2000) }
    : part;
}

/** Whether a text shows values or props, not only words and links. */
export function showsValues(parts: readonly TemplatePart[]) {
  return parts.some((part) => typeof part !== 'string' && !isWordLink(part));
}

/**
 * A text's next content. While it links a value it is a template, and its own
 * words stay as they are for Placeholders; with no value left, its words are
 * its own again. Links on its words are part of the template too.
 */
export function withTemplate<Node extends WordedNode>(
  node: Node,
  parts: TemplatePart[],
): Node {
  const tidy = tidyTemplate(parts).map(shortened);
  const { links: current, ...rest } = node;
  const { text: _, ...links } = current ?? {};
  const words = showsValues(tidy)
    ? node.text
    : templateSource(tidy, []).slice(0, 2000);

  if (tidy.some((part) => typeof part !== 'string')) {
    return {
      ...node,
      text: words,
      links: { ...links, text: tidy as TextTemplate },
    };
  }

  return {
    ...rest,
    text: words,
    ...(Object.keys(links).length > 0 && { links }),
  } as Node;
}

/** Keeps each linked value as the words it shows now, and links nothing. */
export function unlinkTemplate<Node extends WordedNode>(
  node: Node,
  words: (link: ValueLink | PropLink | ValueSource) => string | undefined,
) {
  return withTemplate(
    node,
    editedTemplate(node).map((part) =>
      typeof part === 'string' || isWordLink(part) ? part : (words(part) ?? ''),
    ),
  );
}

/** A piece as typed: words, or a prop as `{Name}`. */
function partSource(part: TemplatePart, props: readonly ComponentProp[]) {
  if (typeof part === 'string') {
    return part;
  }

  if (isWordLink(part)) {
    return part.words;
  }

  return isPropLink(part)
    ? `{${props.find((prop) => prop.id === part.prop)?.name ?? 'Missing prop'}}`
    : '';
}

/** A text as typed: its words, with each prop as `{Name}`. */
export function templateSource(
  parts: readonly TemplatePart[],
  props: readonly ComponentProp[],
) {
  return parts.map((part) => partSource(part, props)).join('');
}

/** The pieces of a text between two characters of its source. */
function templateSlice(
  parts: readonly TemplatePart[],
  props: readonly ComponentProp[],
  start: number,
  end: number,
): TemplatePart[] {
  let from = 0;

  return parts.map((part) => {
    const source = partSource(part, props);
    const words = source.slice(
      Math.max(0, start - from),
      Math.max(0, end - from),
    );

    from += source.length;

    return isWordLink(part) ? { ...part, words } : words;
  });
}

/** The link that holds the characters on both sides of a change, if one does. */
function linkAround(
  parts: readonly TemplatePart[],
  props: readonly ComponentProp[],
  start: number,
  end: number,
) {
  let from = 0;

  for (const part of parts) {
    const to = from + partSource(part, props).length;

    if (isWordLink(part) && from < start && end < to) {
      return part;
    }

    from = to;
  }

  return undefined;
}

/**
 * A text retyped as `words`, with the caret where the typing left it. Links
 * stay on the words that did not change, and a change inside a link stays
 * inside it.
 */
export function retypeTemplate(
  parts: readonly TemplatePart[],
  words: string,
  caret: number,
  props: readonly ComponentProp[],
): TemplatePart[] {
  const source = templateSource(parts, props);
  // Where the caret was before settles which of two same letters changed.
  const before = Math.max(0, caret + source.length - words.length);
  const next: TemplatePart[] = [];
  let start = 0;
  let end = 0;
  let typed = '';

  function putTyped() {
    const link = linkAround(parts, props, start, end);

    next.push(link ? { ...link, words: typed } : typed);
    typed = '';
  }

  for (const [kind, text] of diff(source, words, before, true)) {
    if (kind === diff.DELETE) {
      end += text.length;
    } else if (kind === diff.INSERT) {
      typed += text;
    } else {
      putTyped();
      next.push(...templateSlice(parts, props, end, end + text.length));
      end += text.length;
      start = end;
    }
  }

  putTyped();

  return tidyTemplate(next).flatMap((part) =>
    typeof part === 'string' ? readProps(part, props, parts) : [part],
  );
}

/** Words with each `{Name}` of a prop that can be text as that prop. */
export function readProps(
  words: string,
  props: readonly ComponentProp[],
  previous: readonly TemplatePart[] = [],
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
