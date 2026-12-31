import type { ElementField } from '@texivora/editor-plugin/elements';
import {
  type ElementData,
  isPropLink,
  isValueSource,
  type PageNode,
  type SourceInput,
  type ValueSource,
} from '@texivora/kernel';
import { z } from 'zod';
import {
  editedTemplate,
  type TemplatePart,
  type WordedNode,
  withTemplate,
} from './text-template';

/** Where an element that no plugin draws can take what a plugin gives. */
export const valuePlace = z.enum(['text', 'image', 'visible']);
export type ValuePlace = z.infer<typeof valuePlace>;

/** Those places as fields, which say what kind of value fits each. */
export const placeFields = {
  text: { name: 'text', label: 'Text', type: 'text', isOptional: true },
  image: { name: 'image', label: 'Image', type: 'image', isOptional: true },
  visible: {
    name: 'visible',
    label: 'Visible',
    type: 'switch',
    isOptional: false,
  },
} satisfies Record<ValuePlace, ElementField>;

export function isWorded(node: PageNode): node is WordedNode {
  return node.type === 'text' || node.type === 'rectangle';
}

/** The values that plugins give a text, in order. */
export function textSources(node: PageNode) {
  return isWorded(node) ? editedTemplate(node).filter(isValueSource) : [];
}

/** What an image shows and whether an element does, if something gives it. */
export function placedValue(
  node: PageNode,
  place: Exclude<ValuePlace, 'text'>,
): ElementData | undefined {
  const { link, visible } = node.bind ?? {};

  if (place === 'visible') {
    return node.visible ?? (visible ? { prop: visible } : undefined);
  }

  return node.type === 'image'
    ? (node.links?.image ?? (link ? { prop: link } : undefined))
    : undefined;
}

/** An element with something else that gives its image or whether it shows. */
export function withPlacedValue(
  node: PageNode,
  place: Exclude<ValuePlace, 'text'>,
  value: ElementData | undefined,
): PageNode {
  const slot = place === 'visible' ? 'visible' : 'link';
  const { bind, ...rest } = node;
  const { [slot]: _, ...others } = bind ?? {};
  const isProp = value !== undefined && isPropLink(value);
  const binds = isProp ? { ...others, [slot]: value.prop } : others;
  const given = isProp ? undefined : value;
  const next = {
    ...rest,
    ...(Object.keys(binds).length > 0 && { bind: binds }),
  } as PageNode;

  if (place === 'visible') {
    const { visible: _visible, ...own } = next;

    return { ...own, ...(given && { visible: given }) } as PageNode;
  }

  if (next.type !== 'image') {
    return next;
  }

  const { links, ...own } = next;
  const { image: _image, ...kept } = links ?? {};
  const linked = { ...kept, ...(given && { image: given }) };

  return { ...own, ...(Object.keys(linked).length > 0 && { links: linked }) };
}

/** A text with another of the values that plugins give it, or one more. */
export function withTextSource(
  node: WordedNode,
  index: number,
  source: ValueSource,
): PageNode {
  const parts = editedTemplate(node);
  const at = parts.flatMap((part, place) =>
    isValueSource(part) ? [place] : [],
  )[index];

  return withTemplate(
    node,
    at === undefined ? [...parts, source] : parts.with(at, source),
  );
}

/** Which of the values that plugins give it a piece of a text is. */
export function sourceIndex(parts: readonly TemplatePart[], at: number) {
  return parts.slice(0, at).filter(isValueSource).length;
}

/** What shows until rules or the like are set up: what the element had. */
export function currentValue(
  node: PageNode,
  place: Exclude<ValuePlace, 'text'>,
): SourceInput | undefined {
  const value = placedValue(node, place);

  if (value) {
    return value;
  }

  if (place === 'visible') {
    return { value: true };
  }

  return node.type === 'image' && node.assetId
    ? { value: { type: 'asset', assetId: node.assetId } }
    : undefined;
}
