import { z } from 'zod';
import { formattedWords } from './formatted-text';
import {
  type ElementValue,
  isPropLink,
  isValueSource,
  isWordLink,
  joinedWords,
  maximumElementText,
  type PropLink,
  type SourceInput,
  type TextTemplate,
  textPieces,
  type ValueDisplay,
  type ValueLink,
  type ValueSource,
  type WordLink,
} from './page-links';
import {
  type ElementData,
  type FilledPart,
  filledValues,
  type ImageNode,
  linkAction,
  outsideAddress,
  type PageAction,
  type PageNode,
  pageAction,
} from './pages';
import { elementPageAddress, type PluginNode } from './plugin-elements';
import { formatValue, type LinkedValue } from './value-format';

/** A linked value as its data holds it, with its column's type. */
export type LinkedCell = { value: LinkedValue; type: string };

/**
 * Reads a link for the row an element is drawn in, or undefined when there
 * is nothing to show: its variable or column is gone, its data has not
 * arrived, or it has no such row.
 */
export type ReadLink = (link: ValueLink) => LinkedCell | undefined;

/**
 * What a plugin gives for a value, with the ones it looks at to read by their
 * name. Its answer has nothing in it for no value, and there is no answer if
 * the plugin is gone.
 */
export type GiveSource = (
  source: ValueSource,
  read: (name: string) => LinkedCell | undefined,
) => { cell: LinkedCell | undefined } | undefined;

// An image field holds the ID of an image in the project's library.
const assetId = z.uuid();

function cellText({ value, type }: LinkedCell, display?: ValueDisplay) {
  return type === 'formatted' && typeof value === 'string'
    ? formatValue(formattedWords(value), 'text', display)
    : formatValue(value, type, display);
}

/** A linked value's words with its display options. */
export function linkedText(link: ValueLink, read: ReadLink) {
  const cell = read(link);

  return cell && cellText(cell, link.display);
}

/** What a plugin gives, with what it looks at read from the same data. */
export function givenValue(
  source: ValueSource,
  read: ReadLink,
  give: GiveSource | undefined,
) {
  return give?.(source, (name) => {
    const input = source.inputs[name];

    return input && plainAddress(readSource(input, read, give));
  });
}

/** The words that a plugin gives. An image has none. */
export function givenText(
  source: ValueSource,
  read: ReadLink,
  give: GiveSource | undefined,
) {
  const given = givenValue(source, read, give);

  if (!given) {
    return undefined;
  }

  return given.cell && given.cell.type !== 'image' ? cellText(given.cell) : '';
}

/**
 * A template's words and links with its values in place, when every value in
 * it can be shown. One with a prop cannot: its copy, or the main design being
 * edited, gives the value.
 */
function templatePieces(
  template: TextTemplate,
  read: ReadLink,
  give: GiveSource | undefined,
) {
  function wordsOf(part: Exclude<TextTemplate[number], PropLink>) {
    if (typeof part === 'string' || isWordLink(part)) {
      return part;
    }

    return isValueSource(part)
      ? givenText(part, read, give)
      : linkedText(part, read);
  }

  const pieces: (string | WordLink)[] = [];

  for (const part of template) {
    if (isPropLink(part)) {
      return undefined;
    }

    const shown = wordsOf(part);

    if (shown === undefined) {
      return undefined;
    }

    pieces.push(shown);
  }

  return joinedWords(pieces);
}

/** A worded element with the values of its text in place. */
function withLinkedText(
  node: Extract<PageNode, { type: 'text' | 'rectangle' }>,
  read: ReadLink,
  give: GiveSource | undefined,
): PageNode {
  const pieces =
    node.links?.text && templatePieces(node.links.text, read, give);

  if (!pieces) {
    return node;
  }

  return {
    ...node,
    text: pieces
      .map((piece) => (typeof piece === 'string' ? piece : piece.words))
      .join(''),
    // The links stay in place, for what draws the text.
    ...(textPieces(pieces) && { links: { ...node.links, text: pieces } }),
  };
}

/**
 * Where a value leads: a link field's action, or an address held as text.
 * A section of a page means nothing outside it, so data cannot name one, and
 * an action of a plugin leads nowhere.
 */
function linkedAction(value: LinkedValue): PageAction | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }

  let stored: unknown;

  try {
    stored = JSON.parse(value);
  } catch {
    return linkAction(value, []);
  }

  const action = pageAction.safeParse(stored);

  return action.success && !['scrollTo', 'plugin'].includes(action.data.type)
    ? action.data
    : undefined;
}

/** The one value a text shows, with no words beside it. */
function soleLink(node: PageNode): ValueLink | ValueSource | undefined {
  if (node.type !== 'text') {
    return undefined;
  }

  const parts: readonly FilledPart[] | TextTemplate | undefined =
    filledValues(node)?.text ?? node.links?.text;
  const [part] = parts ?? [];

  if (parts?.length !== 1 || typeof part !== 'object') {
    return undefined;
  }

  if ('variable' in part || isValueSource(part)) {
    return part;
  }

  return 'value' in part && typeof part.value === 'object'
    ? part.value
    : undefined;
}

/** Changes the height an element has in each of its size classes. */
function withHeights(
  overrides: PageNode['overrides'],
  change: (height: PageNode['height']) => PageNode['height'],
): PageNode['overrides'] {
  if (!overrides) {
    return undefined;
  }

  return Object.fromEntries(
    Object.entries(overrides).map(([size, override]) => [
      size,
      override?.height
        ? { ...override, height: change(override.height) }
        : override,
    ]),
  );
}

/** An image has no words to be as tall as, so it gets a height to show at. */
function pictureHeight(height: PageNode['height']): PageNode['height'] {
  return height.mode === 'hug' ? { mode: 'fixed', value: 120 } : height;
}

/**
 * An element as the kind of its value draws it. A text of one image field is
 * an image in its place, and an image with only a field of words is a text.
 * Each copy decides by its own data, so the component's design stays as it is.
 */
function presentedNode(
  node: PageNode,
  read: ReadLink,
  give: GiveSource | undefined,
): PageNode {
  const sole = soleLink(node);

  if (
    node.type === 'text' &&
    sole &&
    readSource(sole, read, give)?.type === 'image'
  ) {
    const { text: _, variant: _v, links: _l, ...place } = node;

    return {
      ...place,
      type: 'image',
      alt: '',
      fit: 'cover',
      links: { image: sole },
      height: pictureHeight(node.height),
      overrides: withHeights(node.overrides, pictureHeight),
    };
  }

  const image = node.type === 'image' ? node.links?.image : undefined;

  if (
    node.type === 'image' &&
    !node.assetId &&
    image &&
    !isValueSource(image)
  ) {
    const cell = read(image);

    if (
      cell &&
      cell.type !== 'image' &&
      cell.value !== null &&
      !assetId.safeParse(cell.value).success
    ) {
      const { alt: _, fit: _f, links: _l, ...place } = node;

      return {
        ...place,
        type: 'text',
        text: '',
        variant: 'paragraph',
        links: { text: [image] },
        height: { mode: 'hug' },
        overrides: withHeights(node.overrides, () => ({ mode: 'hug' })),
      };
    }
  }

  return node;
}

/**
 * The formatted text an element shows in full. Beside other words, cut short
 * or in another letter case, only its words are shown.
 */
function shownArticle(
  node: PageNode,
  read: ReadLink,
  give: GiveSource | undefined,
) {
  const sole = soleLink(node);
  const display = sole && 'display' in sole ? sole.display : undefined;

  if (!sole || display?.truncate !== undefined || display?.case) {
    return undefined;
  }

  const cell = readSource(sole, read, give);

  return cell?.type === 'formatted' && typeof cell.value === 'string'
    ? cell.value || undefined
    : undefined;
}

/** An element as it is drawn, with the formatted text it shows, as Markdown. */
type ArticleNode = PageNode & { article?: string };

/**
 * The formatted text an element is drawn with, if it shows one. Only drawing
 * with data gives it, so no saved page has it.
 */
export function nodeArticle(node: PageNode) {
  return (node as ArticleNode).article;
}

/** What a value set in Studio is, as if data held it. */
function plainCell(value: ElementValue): LinkedCell {
  return typeof value === 'object'
    ? { value: value.assetId, type: 'image' }
    : { value, type: typeof value === 'string' ? 'text' : typeof value };
}

/** A link with its address, for plugins, which don't know how data holds it. */
function plainAddress(cell: LinkedCell | undefined) {
  const action = cell?.type === 'link' ? linkedAction(cell.value) : undefined;
  const address = action && outsideAddress(action);

  return cell && address ? { ...cell, value: address } : cell;
}

/** Reads what gives a value, also when that depends on others. */
function readSource(
  from: ElementData | SourceInput,
  read: ReadLink,
  give: GiveSource | undefined,
): LinkedCell | undefined {
  if (isValueSource(from)) {
    return givenValue(from, read, give)?.cell;
  }

  if ('value' in from) {
    return plainCell(from.value);
  }

  // A prop has its value once a copy gives it.
  return 'prop' in from ? undefined : read(from);
}

/**
 * An element of a plugin with its values from data in place. Where a field is
 * empty it shows its own, so that a row without a picture can still have one.
 * What a plugin decides is final, also when that is nothing.
 */
function withElementData(
  node: PluginNode,
  read: ReadLink,
  give: GiveSource | undefined,
): PageNode {
  const { data, ...rest } = node;

  if (!data) {
    return node;
  }

  const props = { ...rest.props };
  // What has no value stays, for an element that can't do without it.
  const empty: Record<string, ElementData> = {};

  for (const [name, from] of Object.entries(data)) {
    const value = elementData(
      readSource(from, read, give),
      'display' in from ? from.display : undefined,
    );

    if (value !== undefined) {
      props[name] = value;
      continue;
    }

    empty[name] = from;

    if (isValueSource(from)) {
      delete props[name];
    }
  }

  return {
    ...rest,
    props,
    ...(Object.keys(empty).length > 0 && { data: empty }),
  };
}

/** What a linked value is to an element of a plugin, if there is one. */
function elementData(
  cell: LinkedCell | undefined,
  display: ValueDisplay | undefined,
) {
  if (!cell || cell.value === null || cell.value === '') {
    return undefined;
  }

  const { value, type } = cell;

  if (type === 'image') {
    const image = assetId.safeParse(value);

    return image.success
      ? { type: 'asset' as const, assetId: image.data }
      : undefined;
  }

  if (type === 'link') {
    const action = linkedAction(value);

    return action?.type === 'navigate'
      ? elementPageAddress(action.pageId, action.item)
      : action && outsideAddress(action);
  }

  if (typeof value !== 'string' && !display) {
    return value;
  }

  return cellText(cell, display).slice(0, maximumElementText) || undefined;
}

/** An element that takes no space, whatever its sizes and states say. */
function hiddenNode(node: PageNode): PageNode {
  function shown(changes: Record<string, object | undefined>) {
    return Object.fromEntries(
      Object.entries(changes).map(([name, change]) => {
        const { hidden: _, ...kept } = { hidden: undefined, ...change };

        return [name, kept];
      }),
    );
  }

  return {
    ...node,
    hidden: true,
    ...(node.overrides && { overrides: shown(node.overrides) }),
    ...(node.stateOverrides && { stateOverrides: shown(node.stateOverrides) }),
  } as PageNode;
}

/**
 * Whether what decides it hides an element. While a field or the plugin has
 * no answer yet, the element stays for whoever designs it. Published pages
 * wait for the answer; see `dataPage`.
 */
function isHidden(
  node: PageNode,
  read: ReadLink,
  give: GiveSource | undefined,
) {
  if (!node.visible) {
    return false;
  }

  if (isValueSource(node.visible)) {
    const given = givenValue(node.visible, read, give);

    return given !== undefined && given.cell?.value !== true;
  }

  const cell = read(node.visible);

  return cell !== undefined && cell.value !== true;
}

/** An image with what its data or a plugin gives it. */
function withLinkedImage(
  node: ImageNode,
  read: ReadLink,
  give: GiveSource | undefined,
): PageNode {
  const { image, alt } = node.links ?? {};
  const given = isValueSource(image) && givenValue(image, read, give);
  const description = alt && linkedText(alt, read);
  const described = {
    ...node,
    ...(description !== undefined && { alt: description }),
  };

  if (given) {
    const { assetId: _, ...rest } = described;
    const shown = assetId.safeParse(
      given.cell?.type === 'image' ? given.cell.value : undefined,
    );

    // What a plugin decides is final, also when that is no image.
    return { ...rest, ...(shown.success && { assetId: shown.data }) };
  }

  const linked = assetId.safeParse(
    image && !isValueSource(image) && read(image)?.value,
  );

  return { ...described, ...(linked.success && { assetId: linked.data }) };
}

/**
 * An element as its data shows it: linked text, image and description, and
 * in a filled copy, where it goes and whether it shows. Anything whose data
 * cannot be read keeps the element's own value.
 */
export function linkedNode(
  stored: PageNode,
  read: ReadLink,
  /** What plugins give, unless none can run. */
  give?: GiveSource,
): PageNode {
  const drawn = filledValues(stored)?.drawn;
  const node = drawn ? { ...stored, ...drawn } : stored;
  let shown: ArticleNode = presentedNode(node, read, give);

  if (shown.type === 'image') {
    shown = withLinkedImage(shown, read, give);
  } else if (shown.type === 'text' || shown.type === 'rectangle') {
    const article = shownArticle(shown, read, give);

    shown = {
      ...withLinkedText(shown, read, give),
      ...(article !== undefined && { article }),
    };
  }

  if (shown.type === 'plugin') {
    shown = withElementData(shown, read, give);
  }

  const filled = filledValues(node);
  const ownAction = node.type === 'rectangle' ? node.links?.action : undefined;
  const actionLink = filled?.action ?? ownAction;
  const target = actionLink && read(actionLink);
  const visible = filled?.visible && read(filled.visible);

  if (target) {
    const { action: _, ...rest } = shown;
    const action = linkedAction(target.value);
    shown = { ...rest, ...(action && { action }) } as PageNode;
  }

  // Left empty, yes or no means no.
  if ((visible && visible.value !== true) || isHidden(node, read, give)) {
    return hiddenNode(shown);
  }

  if (!visible) {
    return shown;
  }

  // The row's yes replaces the copy's own choice to hide the element, but
  // not a size class's or state's.
  return filled?.hidden ? { ...shown, hidden: false } : shown;
}
