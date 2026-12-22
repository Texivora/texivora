import { z } from 'zod';
import { isPropLink, type TextTemplate, type ValueLink } from './page-links';
import {
  filledValues,
  linkAction,
  type PageAction,
  type PageNode,
  pageAction,
} from './pages';
import { formatValue, type LinkedValue } from './value-format';

/** A linked value as its data holds it, with its column's type. */
export type LinkedCell = { value: LinkedValue; type: string };

/**
 * Reads a link for the row an element is drawn in, or undefined when there
 * is nothing to show: its variable or column is gone, its data has not
 * arrived, or it has no such row.
 */
export type ReadLink = (link: ValueLink) => LinkedCell | undefined;

// An image field holds the ID of an image in the project's library.
const assetId = z.uuid();

/** A linked value's words with its display options. */
export function linkedText(link: ValueLink, read: ReadLink) {
  const cell = read(link);

  return cell && formatValue(cell.value, cell.type, link.display);
}

/**
 * A template's words, when every value in it can be shown. One with a prop
 * cannot: its copy, or the main design being edited, gives the value.
 */
function templateWords(template: TextTemplate, read: ReadLink) {
  const words = template.map((part) =>
    typeof part === 'string'
      ? part
      : isPropLink(part)
        ? undefined
        : linkedText(part, read),
  );

  return words.includes(undefined) ? undefined : words.join('');
}

/**
 * Where a value leads: a link field's action, or an address held as text.
 * A section of a page means nothing outside it, so data cannot name one.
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

  return action.success && action.data.type !== 'scrollTo'
    ? action.data
    : undefined;
}

/**
 * An element as its data shows it: linked text, image and description, and
 * in a filled copy, where it goes and whether it shows. Anything whose data
 * cannot be read keeps the element's own value.
 */
export function linkedNode(node: PageNode, read: ReadLink): PageNode {
  let shown = node;

  if (shown.type === 'image' && shown.links) {
    const { image, alt } = shown.links;
    const linkedImage = assetId.safeParse(image && read(image)?.value);
    const description = alt && linkedText(alt, read);

    shown = {
      ...shown,
      ...(linkedImage.success && { assetId: linkedImage.data }),
      ...(description !== undefined && { alt: description }),
    };
  } else if (
    (shown.type === 'text' || shown.type === 'rectangle') &&
    shown.links?.text
  ) {
    const text = templateWords(shown.links.text, read);

    shown = text === undefined ? shown : { ...shown, text };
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
