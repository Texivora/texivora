import type {
  PageDocument,
  PageLayout,
  PageNode,
  PagePosition,
  PageSize,
} from '@texivora/kernel';
import { contentHeight } from './length';

export type Box = { x: number; y: number; width: number; height: number };

const flexAlign = {
  start: 'flex-start',
  center: 'center',
  end: 'flex-end',
  stretch: 'stretch',
  'space-between': 'space-between',
} as const;

/** CSS for one axis of an element's size, given how its parent lays it out. */
function sizeStyle(
  size: PageSize,
  axis: 'width' | 'height',
  parent: PageLayout['direction'] | undefined,
  placed: boolean,
) {
  const main =
    !placed &&
    ((parent === 'horizontal' && axis === 'width') ||
      (parent === 'vertical' && axis === 'height'));
  const value =
    size.mode === 'fixed'
      ? `${size.value}px`
      : size.mode === 'relative'
        ? `${size.percent}%`
        : size.mode === 'hug'
          ? 'fit-content'
          : main || (!placed && parent && parent !== 'free')
            ? 'auto'
            : '100%';

  return {
    value,
    grow: size.mode === 'fill' && main,
    stretch: size.mode === 'fill' && !main && !placed && parent !== 'free',
    min: size.min,
    max: size.max,
  };
}

/** CSS offsets for an absolutely placed element, following its anchors. */
function placement(node: PageNode, box: Box | null | undefined) {
  const position: Omit<PagePosition, 'mode'> = node.position ?? {
    mode: 'absolute' as const,
    x: 0,
    y: 0,
    horizontal: 'left' as const,
    vertical: 'top' as const,
  };
  const x = box?.x ?? position.x;
  const y = box?.y ?? position.y;
  const horizontal = box ? 'left' : position.horizontal;
  const vertical = box ? 'top' : position.vertical;
  const translate = [
    horizontal === 'center' ? '-50%' : '0',
    vertical === 'center' ? '-50%' : '0',
  ];

  return {
    left:
      horizontal === 'left' || horizontal === 'stretch'
        ? x
        : horizontal === 'center'
          ? `calc(50% + ${x}px)`
          : undefined,
    right:
      horizontal === 'right'
        ? x
        : horizontal === 'stretch'
          ? (position.right ?? x)
          : undefined,
    top:
      vertical === 'top' || vertical === 'stretch'
        ? y
        : vertical === 'center'
          ? `calc(50% + ${y}px)`
          : undefined,
    bottom:
      vertical === 'bottom'
        ? y
        : vertical === 'stretch'
          ? (position.bottom ?? y)
          : undefined,
    transform:
      horizontal === 'center' || vertical === 'center'
        ? `translate(${translate.join(', ')})`
        : undefined,
    stretchWidth: horizontal === 'stretch',
    stretchHeight: vertical === 'stretch',
  };
}

/** How text sits in its box, top to bottom. */
const verticalAlign = {
  top: 'flex-start',
  middle: 'center',
  bottom: 'flex-end',
} as const;

/**
 * The CSS for one element, shared by Studio and published pages so both lay
 * out and style a document identically. Property names follow the DOM style
 * object, so React can use the result directly. A `box` overrides the
 * element's placement and size while Studio drags or resizes it.
 */
export function nodeStyle(
  document: PageDocument,
  node: PageNode,
  options: { box?: Box | null } = {},
) {
  const { box } = options;
  const isRoot = node.parentId === null;
  const parent = document.nodes.find((item) => item.id === node.parentId);
  const direction =
    parent?.type === 'rectangle' ? parent.layout.direction : undefined;
  const placed =
    !isRoot && (direction === 'free' || node.position !== undefined);
  const offsets = placed ? placement(node, box) : undefined;
  const isHeading = node.type === 'text' && node.variant === 'heading';
  // A combined shape paints its outline instead of its box.
  const combined = node.type === 'rectangle' && node.operation !== undefined;
  const width = sizeStyle(node.width, 'width', direction, placed);
  const height = sizeStyle(node.height, 'height', direction, placed);
  const hugsPlaced =
    node.type === 'rectangle' &&
    node.height.mode === 'hug' &&
    (isRoot ||
      (node.layout.direction === 'free' &&
        document.nodes.some((child) => child.parentId === node.id)));

  return {
    position: placed ? ('absolute' as const) : ('relative' as const),
    flexShrink: width.grow || height.grow ? 1 : 0,
    flexGrow: width.grow || height.grow ? 1 : undefined,
    flexBasis: width.grow || height.grow ? 0 : undefined,
    alignSelf: width.stretch || height.stretch ? 'stretch' : undefined,
    left: offsets?.left,
    right: offsets?.right,
    top: offsets?.top,
    bottom: offsets?.bottom,
    transform:
      [offsets?.transform, node.rotation ? `rotate(${node.rotation}deg)` : '']
        .filter(Boolean)
        .join(' ') || undefined,
    width: box
      ? `${box.width}px`
      : offsets?.stretchWidth
        ? undefined
        : width.value,
    height: hugsPlaced
      ? `${contentHeight(document, node.id)}px`
      : box
        ? `${box.height}px`
        : offsets?.stretchHeight
          ? undefined
          : height.value,
    minWidth: width.min,
    maxWidth: width.max,
    minHeight: hugsPlaced ? undefined : height.min,
    maxHeight: hugsPlaced ? undefined : height.max,
    backgroundColor: combined ? undefined : node.appearance?.fill,
    color: node.appearance?.color,
    borderColor: combined ? undefined : node.appearance?.borderColor,
    borderWidth: combined ? undefined : node.appearance?.borderWidth,
    borderStyle:
      !combined && node.appearance?.borderWidth ? 'solid' : undefined,
    borderRadius:
      node.type === 'circle' || combined ? undefined : node.appearance?.radius,
    opacity: node.appearance?.opacity,
    fontFamily: node.appearance?.fontFamily,
    fontSize: node.appearance?.fontSize ?? (isHeading ? 32 : undefined),
    fontWeight: node.appearance?.fontWeight ?? (isHeading ? 600 : undefined),
    lineHeight: node.appearance?.lineHeight,
    textAlign: node.appearance?.textAlign,
    ...(node.type === 'text' &&
      node.appearance?.verticalAlign && {
        display: 'flex',
        flexDirection: 'column' as const,
        justifyContent: verticalAlign[node.appearance.verticalAlign],
      }),
  };
}

/** The CSS for a rectangle's children container, which applies its layout. */
export function childrenStyle(node: Extract<PageNode, { type: 'rectangle' }>) {
  const { layout } = node;
  const stack = layout.direction !== 'free';
  const { top, right, bottom, left } = layout.padding;

  return {
    position: 'relative' as const,
    width: '100%',
    height: '100%',
    display: stack ? 'flex' : undefined,
    flexDirection: stack
      ? layout.direction === 'vertical'
        ? ('column' as const)
        : ('row' as const)
      : undefined,
    flexWrap: stack && layout.wrap ? ('wrap' as const) : undefined,
    alignItems: stack ? flexAlign[layout.align] : undefined,
    justifyContent: stack ? flexAlign[layout.justify] : undefined,
    gap: `${layout.gap}px`,
    padding:
      top === right && right === bottom && bottom === left
        ? `${top}px`
        : `${top}px ${right}px ${bottom}px ${left}px`,
  };
}

/**
 * The paint of a combined shape's outline: its fill, and its border as a
 * stroke. Shapes are slate until they are given a fill, like rectangles.
 */
export function shapePaint(node: PageNode) {
  return {
    fill: node.appearance?.fill ?? '#e2e8f0',
    stroke: node.appearance?.borderWidth
      ? (node.appearance.borderColor ?? '#0f172a')
      : undefined,
    strokeWidth: node.appearance?.borderWidth || undefined,
  };
}
