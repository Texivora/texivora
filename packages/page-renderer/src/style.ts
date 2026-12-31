import {
  colorStyle,
  colorVariable,
  fontStack,
  type ImageFit,
  type PageDocument,
  type PageLayout,
  type PageNode,
  type PagePosition,
  type PageSize,
  type ProjectTheme,
  paddingValue,
  radiusValue,
  shapePaintDefaults,
  spacingValue,
  stickyTop,
  typography,
} from '@texivora/kernel';
import type { Style } from './css';
import { contentHeight, contentReach } from './length';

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
 * The height of the closest frame an element scrolls in, when it is set in
 * pixels. The page itself scrolls with the window.
 */
function scrollingHeight(document: PageDocument, parent: PageNode | undefined) {
  let frame = parent;

  while (
    frame &&
    frame.parentId !== null &&
    !(frame.type === 'rectangle' && frame.layout.scroll)
  ) {
    const { parentId } = frame;
    frame = document.nodes.find((node) => node.id === parentId);
  }

  if (!frame || frame.parentId === null) {
    return undefined;
  }

  const height =
    frame.height.mode === 'fixed' ? frame.height.value : frame.height.max;

  return height === undefined
    ? undefined
    : height - 2 * (frame.appearance?.borderWidth ?? 0);
}

/**
 * The CSS for one element, shared by Studio and published pages so both lay
 * out and style a document identically. Property names follow the DOM style
 * object, so React can use the result directly. A `box` overrides the
 * element's placement and size while Studio drags or resizes it. Theme
 * colors stay custom properties so the color scheme can change them; other
 * tokens resolve to their values in `theme`. `window` is the height of the
 * window the page scrolls in; null draws elements that stay in view where they
 * are in the page, as while editing.
 */
export function nodeStyle(
  document: PageDocument,
  node: PageNode,
  options: {
    box?: Box | null;
    theme?: ProjectTheme | undefined;
    window?: string | null;
  } = {},
) {
  // Leaves out what a phone's address bar covers.
  const { box, theme, window = '100dvh' } = options;
  const isRoot = node.parentId === null;
  const parent = document.nodes.find((item) => item.id === node.parentId);
  const direction =
    parent?.type === 'rectangle' ? parent.layout.direction : undefined;
  const placed =
    !isRoot && (direction === 'free' || node.position !== undefined);
  const offsets = placed ? placement(node, box) : undefined;
  const isHeading = node.type === 'text' && node.variant === 'heading';
  const type = typography(node.appearance, theme);
  // A combined shape paints its outline instead of its box.
  const combined = node.type === 'rectangle' && node.operation !== undefined;
  const width = sizeStyle(node.width, 'width', direction, placed);
  const height = sizeStyle(node.height, 'height', direction, placed);
  const top = stickyTop(node, parent);
  const sticks = top !== undefined && window !== null;
  // Taller than the window, its end would never come into view, so it scrolls.
  const limited =
    sticks &&
    (node.type === 'text' || (node.type === 'rectangle' && !combined)) &&
    node.height.mode !== 'fixed';
  const frame = limited ? scrollingHeight(document, parent) : undefined;
  const limit = `calc(${frame === undefined ? window : `min(${window}, ${frame}px)`} - ${top}px)`;
  // Its contents make a page or a component's design taller, as only the
  // browser knows how tall text is. Those placed freely in it can't.
  const hugsFlow =
    isRoot &&
    node.type === 'rectangle' &&
    node.height.mode === 'hug' &&
    node.layout.direction !== 'free';
  const hugsPlaced =
    node.type === 'rectangle' &&
    node.height.mode === 'hug' &&
    node.layout.direction === 'free' &&
    (isRoot || document.nodes.some((child) => child.parentId === node.id));

  return {
    position: placed
      ? ('absolute' as const)
      : sticks
        ? ('sticky' as const)
        : ('relative' as const),
    // What scrolls past goes beneath it.
    zIndex: sticks ? 1 : undefined,
    overflow: limited ? ('auto' as const) : undefined,
    flexShrink: width.grow || height.grow ? 1 : 0,
    flexGrow: width.grow || height.grow ? 1 : undefined,
    flexBasis: width.grow || height.grow ? 0 : undefined,
    // As tall as its row, it would have no room to move.
    alignSelf:
      top !== undefined && direction === 'horizontal'
        ? 'flex-start'
        : width.stretch || height.stretch
          ? 'stretch'
          : undefined,
    left: offsets?.left,
    right: offsets?.right,
    top: sticks ? top : offsets?.top,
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
      ? `${contentHeight(document, node.id, theme)}px`
      : box
        ? `${box.height}px`
        : offsets?.stretchHeight
          ? undefined
          : height.value,
    minWidth: width.min,
    maxWidth: width.max,
    minHeight: hugsFlow
      ? `${contentHeight(document, node.id, theme)}px`
      : hugsPlaced
        ? undefined
        : height.min,
    maxHeight: limited
      ? height.max === undefined
        ? limit
        : `min(${height.max}px, ${limit})`
      : hugsPlaced
        ? undefined
        : height.max,
    backgroundColor: combined ? undefined : colorStyle(node.appearance?.fill),
    color: colorStyle(node.appearance?.color),
    borderColor: combined
      ? undefined
      : colorStyle(node.appearance?.borderColor),
    borderWidth: combined ? undefined : node.appearance?.borderWidth,
    borderStyle:
      !combined && node.appearance?.borderWidth ? 'solid' : undefined,
    borderRadius:
      node.type === 'circle' || combined
        ? undefined
        : radiusValue(node.appearance?.radius, theme),
    opacity: node.appearance?.opacity,
    fontFamily: type.fontFamily && fontStack(type.fontFamily),
    fontSize: type.fontSize ?? (isHeading ? 32 : undefined),
    fontWeight: type.fontWeight ?? (isHeading ? 600 : undefined),
    lineHeight: type.lineHeight,
    letterSpacing: type.letterSpacing,
    textAlign: node.appearance?.textAlign,
    // Makes the box of its contents as tall as itself.
    ...(hugsFlow && {
      display: 'grid',
      gridTemplateColumns: 'minmax(0, 1fr)',
    }),
    ...(node.type === 'text' &&
      node.appearance?.verticalAlign && {
        display: 'flex',
        flexDirection: 'column' as const,
        justifyContent: verticalAlign[node.appearance.verticalAlign],
      }),
  };
}

/**
 * What the page's CSS changes so it is as tall as the window it is shown in,
 * `height`, rather than its frame, and taller only for content that needs it.
 * Content in the page's flow stretches it on its own; placed elements do not,
 * so the page is told how far down they reach. Free elements then follow the
 * window: centered ones stay centered and right-anchored ones stay at the
 * right edge.
 */
export function fillWindowStyle(
  document: PageDocument,
  root: PageNode,
  options: { height: string; theme?: ProjectTheme | undefined },
) {
  return {
    width: '100%',
    minWidth: undefined,
    maxWidth: undefined,
    height: undefined,
    maxHeight: undefined,
    minHeight: `max(${contentReach(document, root.id, options.theme)}px, ${options.height})`,
    // The children's box grows to the page's height, so elements pinned to
    // the bottom or center follow the window.
    display: 'flex',
    gridTemplateColumns: undefined,
    flexDirection: 'column' as const,
  };
}

/**
 * What the children's box of a page that fills its window changes. The window
 * scrolls the page, so its box does not, which would hold on to elements that
 * stay in view.
 */
export function fillWindowChildrenStyle(root: PageNode) {
  return {
    height: undefined,
    // The window decides how tall the page is, not its frame.
    minHeight: undefined,
    flex: '1 0 auto',
    ...(root.type === 'rectangle' &&
      root.layout.scroll && {
        overflow: undefined,
        overscrollBehavior: undefined,
      }),
  };
}

/**
 * The CSS for an image inside its element's box. It fills the box, or keeps
 * its own proportions when the box hugs it.
 */
export function imageStyle(fit: ImageFit) {
  return {
    display: 'block',
    width: '100%',
    height: '100%',
    objectFit: fit,
  };
}

/** The CSS for a rectangle's children container, which applies its layout. */
export function childrenStyle(
  node: Extract<PageNode, { type: 'rectangle' }>,
  theme?: ProjectTheme,
) {
  const { layout } = node;
  const stack = layout.direction !== 'free';
  // A row with columns places its children in equal columns, line by line.
  const grid =
    layout.direction === 'horizontal' && layout.columns !== undefined;
  // A column with rows fills each column before starting the next.
  const columns = layout.direction === 'vertical' && layout.rows !== undefined;
  const lines = grid || columns;
  const line = grid && layout.oneLine === true;
  const gap = spacingValue(layout.gap, theme);
  const { top, right, bottom, left } = paddingValue(layout.padding, theme);
  // A content width keeps the children in a centered column.
  const column = layout.contentWidth ? layout.contentWidth : undefined;

  return {
    position: 'relative' as const,
    width: '100%',
    maxWidth: column === undefined ? undefined : `${column}px`,
    marginInline: column === undefined ? undefined : 'auto',
    height: '100%',
    // A share of a height that the content decides is none, so what makes the
    // element taller than its content makes this taller too.
    minHeight:
      stack && node.height.mode === 'hug' && node.height.min
        ? `${node.height.min - 2 * (node.appearance?.borderWidth ?? 0)}px`
        : undefined,
    overflow: layout.scroll
      ? ('auto' as const)
      : layout.clip
        ? // Unlike `hidden`, it lets elements inside stay in view.
          ('clip' as const)
        : undefined,
    overscrollBehavior: layout.scroll ? ('contain' as const) : undefined,
    display: lines ? 'grid' : stack ? 'flex' : undefined,
    gridTemplateColumns:
      grid && !line ? `repeat(${layout.columns}, minmax(0, 1fr))` : undefined,
    gridTemplateRows: columns ? `repeat(${layout.rows}, auto)` : undefined,
    gridAutoFlow: columns || line ? ('column' as const) : undefined,
    // One line divides the width by how many fit it. Columns are as wide as
    // their children, and share what is left.
    gridAutoColumns: line
      ? `calc((100% - ${(layout.columns! - 1) * gap}px) / ${layout.columns})`
      : columns
        ? 'minmax(max-content, 1fr)'
        : undefined,
    flexDirection:
      stack && !lines
        ? layout.direction === 'vertical'
          ? ('column' as const)
          : ('row' as const)
        : undefined,
    flexWrap: stack && !lines && layout.wrap ? ('wrap' as const) : undefined,
    alignItems: stack ? flexAlign[layout.align] : undefined,
    justifyContent: stack && !grid ? flexAlign[layout.justify] : undefined,
    alignContent: columns ? 'start' : undefined,
    gap: `${gap}px`,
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
    fill: colorStyle(node.appearance?.fill) ?? shapePaintDefaults.fill,
    stroke: node.appearance?.borderWidth
      ? (colorStyle(node.appearance.borderColor) ??
        shapePaintDefaults.borderColor)
      : undefined,
    strokeWidth: node.appearance?.borderWidth || undefined,
  };
}

/** The color that each name of the CSS of UI plugins has, by its role. */
const elementColors = {
  '--background': ['background', '#ffffff'],
  '--foreground': ['text', '#0f172a'],
  '--card': ['surface', '#f8fafc'],
  '--card-foreground': ['text', '#0f172a'],
  '--muted': ['surface', '#f8fafc'],
  '--muted-foreground': ['mutedText', '#475569'],
  '--accent': ['surface', '#f8fafc'],
  '--accent-foreground': ['text', '#0f172a'],
  '--primary': ['primary', '#4f46e5'],
  '--primary-foreground': ['onPrimary', '#ffffff'],
  '--border': ['border', '#e2e8f0'],
  '--ring': ['primary', '#4f46e5'],
} as const;

/**
 * What the CSS of UI plugins reads, from the theme of a project, so an element
 * of a plugin has the look of the page around it.
 */
export function elementVariables(theme: ProjectTheme | undefined): Style {
  const radius = theme?.radii.find(({ role }) => role === 'medium')?.value;

  return {
    ...Object.fromEntries(
      Object.entries(elementColors).map(([name, [role, usual]]) => {
        const token = theme?.colors.find((color) => color.role === role);

        return [name, token ? `var(${colorVariable(token.id)})` : usual];
      }),
    ),
    '--radius': `${radius ?? 8}px`,
  };
}
