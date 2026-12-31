import { z } from 'zod';
import { formattedWords } from './formatted-text';
import {
  isPropLink,
  isWordLink,
  joinedWords,
  type TextTemplate,
  textPieces,
  type ValueDisplay,
  type ValueLink,
  type WordLink,
} from './page-links';
import {
  type ElementData,
  type elementValue,
  type FilledPart,
  filledValues,
  isValueSource,
  linkAction,
  maximumElementText,
  outsideAddress,
  type PageAction,
  type PageNode,
  pageAction,
  type SourceInput,
  type ValueSource,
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

/**
 * A template's words and links with its values in place, when every value in
 * it can be shown. One with a prop cannot: its copy, or the main design being
 * edited, gives the value.
 */
function templatePieces(template: TextTemplate, read: ReadLink) {
  const pieces: (string | WordLink)[] = [];

  for (const part of template) {
    if (isPropLink(part)) {
      return undefined;
    }

    const shown =
      typeof part === 'string' || isWordLink(part)
        ? part
        : linkedText(part, read);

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
): PageNode {
  const pieces = node.links?.text && templatePieces(node.links.text, read);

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
function soleLink(node: PageNode): ValueLink | undefined {
  if (node.type !== 'text') {
    return undefined;
  }

  const parts: readonly FilledPart[] | TextTemplate | undefined =
    filledValues(node)?.text ?? node.links?.text;
  const [part] = parts ?? [];

  if (parts?.length !== 1 || typeof part !== 'object') {
    return undefined;
  }

  if ('variable' in part) {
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
function presentedNode(node: PageNode, read: ReadLink): PageNode {
  const sole = soleLink(node);

  if (node.type === 'text' && sole && read(sole)?.type === 'image') {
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

  if (node.type === 'image' && !node.assetId && node.links?.image) {
    const cell = read(node.links.image);

    if (
      cell &&
      cell.type !== 'image' &&
      cell.value !== null &&
      !assetId.safeParse(cell.value).success
    ) {
      const { alt: _, fit: _f, links, ...place } = node;

      return {
        ...place,
        type: 'text',
        text: '',
        variant: 'paragraph',
        links: { text: [links!.image!] },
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
function shownArticle(node: PageNode, read: ReadLink) {
  const sole = soleLink(node);

  if (!sole || sole.display?.truncate !== undefined || sole.display?.case) {
    return undefined;
  }

  const cell = read(sole);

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
function plainCell(value: z.infer<typeof elementValue>): LinkedCell {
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
    return give?.(from, (name) => {
      const input = from.inputs[name];

      return input && plainAddress(readSource(input, read, give));
    })?.cell;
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

/**
 * An element as its data shows it: linked text, image and description, and
 * in a filled copy, where it goes and whether it shows. Anything whose data
 * cannot be read keeps the element's own value.
 */
export function linkedNode(
  node: PageNode,
  read: ReadLink,
  /** What plugins give, unless none can run. */
  give?: GiveSource,
): PageNode {
  let shown: ArticleNode = presentedNode(node, read);

  if (shown.type === 'image' && shown.links) {
    const { image, alt } = shown.links;
    const linkedImage = assetId.safeParse(image && read(image)?.value);
    const description = alt && linkedText(alt, read);

    shown = {
      ...shown,
      ...(linkedImage.success && { assetId: linkedImage.data }),
      ...(description !== undefined && { alt: description }),
    };
  } else if (shown.type === 'text' || shown.type === 'rectangle') {
    const article = shownArticle(shown, read);

    shown = {
      ...withLinkedText(shown, read),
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

  if (!visible) {
    return shown;
  }

  // Left empty, yes or no means no.
  if (visible.value !== true) {
    return { ...shown, hidden: true };
  }

  // The row's yes replaces the copy's own choice to hide the element, but
  // not a size class's or state's.
  return filled?.hidden ? { ...shown, hidden: false } : shown;
}
