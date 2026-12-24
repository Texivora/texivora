import { colorStyle, type PageNode } from '@texivora/kernel';
import { shapePaint } from './style';

/** Whether an element changes while the pointer is over it. */
export function hasHover(node: PageNode) {
  return Object.keys(node.appearance?.hover ?? {}).length > 0;
}

/** An element with its hover design as its own look. */
export function hoveredNode(node: PageNode): PageNode {
  return {
    ...node,
    appearance: { ...node.appearance, ...node.appearance?.hover },
  };
}

/**
 * What an element's box changes while the pointer is over it. A border of
 * another width is drawn as an outline over the element's own, which turns
 * transparent, so nothing inside the element moves.
 */
export function hoverStyle(node: PageNode) {
  const hover = node.appearance?.hover;

  if (!hover) {
    return {};
  }

  // A combined shape paints its outline instead of its box.
  if (node.type === 'rectangle' && node.operation !== undefined) {
    return { opacity: hover.opacity };
  }

  const look = {
    backgroundColor: colorStyle(hover.fill),
    color: colorStyle(hover.color),
    opacity: hover.opacity,
  };

  if (hover.borderWidth === undefined) {
    return { ...look, borderColor: colorStyle(hover.borderColor) };
  }

  const color =
    colorStyle(hover.borderColor ?? node.appearance?.borderColor) ??
    'currentColor';

  return {
    ...look,
    borderColor: 'transparent',
    outline: `${hover.borderWidth}px solid ${color}`,
    outlineOffset: `${-hover.borderWidth}px`,
  };
}

/** What a combined shape's outline is painted with under the pointer. */
export function hoverPaint(node: PageNode) {
  const paint = shapePaint(hoveredNode(node));

  // Said outright, or the shape's own stroke would stay.
  return node.appearance?.hover?.borderWidth === 0
    ? { ...paint, strokeWidth: 0 }
    : paint;
}

/** Whether an element takes its parent's text color on hover. */
export function inheritsOnHover(node: PageNode) {
  return node.appearance?.hover?.color === 'inherit';
}

/** What the elements around an element decide about its hover design. */
export type HoverScope<Id> = {
  /** The closest element around it that opens something. */
  linked?: Id | undefined;
  /** What the closest hover design around it is shown for. */
  follows?: Id | undefined;
};

/**
 * The element whose hover shows another's hover design, and the scope of what
 * is inside that one. An element that opens something takes the pointer for
 * everything in it. One that inherits its color on hover changes along with
 * the hover design around it, or its color would lag behind its parent's.
 */
export function hoverScope<Id>(
  element: { id: Id; opens: boolean; hovers: boolean; inherits: boolean },
  around: HoverScope<Id> = {},
): { trigger: Id; inside: HoverScope<Id> } {
  const { id, opens, hovers, inherits } = element;
  const own = opens ? id : (around.linked ?? id);
  const trigger = inherits ? (around.follows ?? own) : own;

  return {
    trigger,
    inside: {
      linked: opens ? id : around.linked,
      follows: hovers ? trigger : (around.follows ?? (opens ? id : undefined)),
    },
  };
}

/**
 * The selectors that match an element's hover design: while the pointer is on
 * its `trigger`, and while the keyboard is on it or on something inside it.
 */
export function hoverSelectors(target: string, trigger = target) {
  const inside = trigger === target ? '' : ` ${target}`;

  return {
    pointer: `${trigger}:hover${inside}`,
    keyboard: `${trigger}:has(:focus-visible)${inside}`,
  };
}

/** Touch screens keep the last touched element hovered, so they are left out. */
export const hoverQuery = '@media (hover:hover)';
