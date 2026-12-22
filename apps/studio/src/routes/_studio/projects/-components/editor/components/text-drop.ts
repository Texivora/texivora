import type { PropLink } from '@texivora/kernel';
import {
  editedTemplate,
  type TemplatePart,
  templateParts,
  tidyTemplate,
  type WordedNode,
  withTemplate,
} from '../../../-utils/text-template';
import type { DropPoint } from './prop-drag';

/** How far a point is from a caret's place, its line counting most. */
function distance(point: DropPoint, x: number, box: DOMRect) {
  const above = Math.max(0, box.top - point.y, point.y - box.bottom);

  return above * 1000 + Math.abs(point.x - x);
}

/** The place between a text's characters nearest a point. */
function nearestOffset(text: Text, point: DropPoint) {
  const range = document.createRange();
  let nearest = { offset: 0, far: Number.POSITIVE_INFINITY };

  for (let index = 0; index < text.length; index += 1) {
    range.setStart(text, index);
    range.setEnd(text, index + 1);

    const box = range.getBoundingClientRect();
    const start = distance(point, box.left, box);
    const end = distance(point, box.right, box);

    if (start < nearest.far) {
      nearest = { offset: index, far: start };
    }

    if (end < nearest.far) {
      nearest = { offset: index + 1, far: end };
    }
  }

  return nearest;
}

/** The first piece of text inside an element. */
function textIn(element: Element) {
  return document
    .createTreeWalker(element, NodeFilter.SHOW_TEXT)
    .nextNode() as Text | null;
}

/**
 * A text with a prop put where it was dropped on the canvas: between the
 * characters or beside the value nearest the point. Nothing, when the text
 * would hold too many pieces.
 */
export function insertAt(
  node: WordedNode,
  prop: PropLink,
  element: HTMLElement,
  point: DropPoint,
) {
  const template = editedTemplate(node);
  const drawn = [...element.querySelectorAll<HTMLElement>('[data-text-part]')];
  let place = { index: template.length, offset: 0, far: Infinity };

  template.forEach((part, index) => {
    const piece = drawn[index] ?? (template.length === 1 ? element : undefined);

    if (!piece) {
      return;
    }

    if (typeof part === 'string') {
      const text = textIn(piece);
      const near = text && nearestOffset(text, point);

      if (near && near.far < place.far) {
        place = { index, ...near };
      }

      return;
    }

    const box = piece.getBoundingClientRect();
    const before = distance(point, box.left, box);
    const after = distance(point, box.right, box);

    if (Math.min(before, after) < place.far) {
      place = {
        index: before < after ? index : index + 1,
        offset: 0,
        far: Math.min(before, after),
      };
    }
  });

  const at = template[place.index];
  const split: TemplatePart[] =
    typeof at === 'string'
      ? [at.slice(0, place.offset), prop, at.slice(place.offset)]
      : at
        ? [prop, at]
        : [prop];
  const parts = [
    ...template.slice(0, place.index),
    ...split,
    ...template.slice(place.index + 1),
  ];

  return tidyTemplate(parts).length > templateParts
    ? undefined
    : withTemplate(node, parts);
}
