import { type PageDocument, type PageNode, scrollsSideways } from './pages';
import {
  type BaseSizeClass,
  type SizeClass,
  sizeClasses,
} from './size-classes';
import { type ProjectTheme, paddingValue, spacingValue } from './theme';

type Rectangle = Extract<PageNode, { type: 'rectangle' }>;
type Spacing = Rectangle['layout']['gap'];

/** Widths an element keeps in each narrower class; wider ones fill instead. */
const widthLimits: Partial<Record<SizeClass, number>> = {
  medium: 760,
  compact: 360,
};

/** How much gaps and padding above the minimum shrink in each class. */
const spacingScale: Partial<Record<SizeClass, number>> = {
  medium: 0.75,
  compact: 0.5,
};

/** How much font sizes above the minimum shrink in each class. */
const fontScale: Partial<Record<SizeClass, number>> = {
  medium: 0.85,
  compact: 0.7,
};

/** Spacing at or below this many pixels is left alone. */
const minimumSpacing = 16;

/** Font sizes at or below this many pixels are left alone. */
const minimumFontSize = 24;

/** The gap a row spread out with space between keeps once it is a column. */
const stackedGap = 24;

/** The column a phone-first page's content keeps on wider screens. */
const phoneContentWidth = 640;

/**
 * Whether a page adapts to narrower size classes on its own. Pages are
 * desktop-first in web apps, so only classes narrower than an `expanded`
 * base adapt, and a page can turn adaptation off.
 */
export function adapts(
  document: PageDocument,
  size: SizeClass,
  base: BaseSizeClass,
) {
  return document.adapt !== false && base === 'expanded' && size !== base;
}

/**
 * Whether a phone-first page adapts to a wider class on its own: its content
 * keeps a centered column instead of stretching across the screen.
 */
export function widens(
  document: PageDocument,
  size: SizeClass,
  base: BaseSizeClass,
) {
  return document.adapt !== false && base === 'compact' && size !== base;
}

/**
 * A phone-first page in a wider class: the page's content sits in a
 * centered column unless the page sets its own content width.
 */
function widenedDocument(document: PageDocument): PageDocument {
  return {
    ...document,
    nodes: document.nodes.map((node) =>
      node.parentId === null &&
      node.type === 'rectangle' &&
      node.layout.contentWidth === undefined
        ? {
            ...node,
            layout: { ...node.layout, contentWidth: phoneContentWidth },
          }
        : node,
    ),
  };
}

/** A spacing length in pixels, shrunk for a class. */
function scaledLength(value: number, size: SizeClass) {
  const scale = spacingScale[size];

  if (!scale || value <= minimumSpacing) {
    return value;
  }

  return Math.max(minimumSpacing, Math.round(value * scale));
}

/**
 * A spacing value shrunk for a class. Theme tokens keep their reference; the
 * theme's own values shrink instead, through `adaptTheme`.
 */
function scaledSpacing(value: Spacing, size: SizeClass): Spacing {
  return typeof value === 'number' ? scaledLength(value, size) : value;
}

/** A font size in pixels, shrunk for a class. */
function scaledFontSize(value: number, size: SizeClass) {
  const scale = fontScale[size];

  if (!scale || value <= minimumFontSize) {
    return value;
  }

  return Math.max(minimumFontSize, Math.round(value * scale));
}

/**
 * A row's layout as a class shows it: wrapping on tablets, a column on phones.
 * A grid keeps at most two columns on tablets and is a column on phones.
 * `theme` is the theme as the class draws it, to tell how wide a token gap is.
 * A list that scrolls `sideways` keeps its lines.
 */
function adaptedLayout(
  layout: Rectangle['layout'],
  size: SizeClass,
  theme: ProjectTheme | undefined,
  sideways: boolean,
): Rectangle['layout'] {
  const padding = {
    top: scaledSpacing(layout.padding.top, size),
    right: scaledSpacing(layout.padding.right, size),
    bottom: scaledSpacing(layout.padding.bottom, size),
    left: scaledSpacing(layout.padding.left, size),
  };

  if (sideways) {
    // Fewer copies share a narrower line, so each stays readable.
    const most = size === 'compact' ? 1 : 2;

    return {
      ...layout,
      gap: scaledSpacing(layout.gap, size),
      padding,
      ...(layout.columns !== undefined && {
        columns: Math.min(layout.columns, most),
      }),
    };
  }

  if (layout.direction !== 'horizontal') {
    const { rows, ...column } = layout;

    return {
      ...column,
      // Phones have room for one column.
      ...(rows !== undefined && size !== 'compact' && { rows }),
      gap: scaledSpacing(layout.gap, size),
      padding,
    };
  }

  if (size !== 'compact' && layout.columns !== undefined) {
    return {
      ...layout,
      gap: scaledSpacing(layout.gap, size),
      padding,
      columns: Math.min(layout.columns, 2),
    };
  }

  if (size !== 'compact') {
    return {
      ...layout,
      gap: scaledSpacing(layout.gap, size),
      padding,
      wrap: true,
    };
  }

  // A row spread out with space between keeps its children apart as a
  // column, rather than pushing them to the column's ends. A token gap stays
  // bound unless the class would draw it narrower than that.
  const spread = layout.justify === 'space-between';
  const scaled = scaledSpacing(layout.gap, size);
  const narrow =
    spread &&
    (typeof scaled === 'number' || theme) &&
    spacingValue(scaled, theme) < stackedGap;
  const gap = narrow ? stackedGap : scaled;
  const { columns: _columns, ...row } = layout;

  return {
    ...row,
    direction: 'vertical',
    justify: spread ? 'start' : layout.justify,
    gap,
    padding,
    wrap: false,
  };
}

/** The height a row's children fill, when the row's height is fixed. */
function rowHeight(row: PageNode | undefined): PageNode['height'] | undefined {
  if (row?.type !== 'rectangle' || row.height.mode !== 'fixed') {
    return undefined;
  }

  const { top, bottom } = row.layout.padding;
  const inner =
    row.height.value -
    (typeof top === 'number' ? top : 0) -
    (typeof bottom === 'number' ? bottom : 0);

  return inner > 0 ? { mode: 'fixed', value: inner } : undefined;
}

/** Whether a node is or belongs to a combined shape, whose outline needs its size. */
function isShapePart(node: PageNode, parent: PageNode | undefined) {
  return (
    (node.type === 'rectangle' && node.operation !== undefined) ||
    (parent?.type === 'rectangle' && parent.operation !== undefined)
  );
}

/**
 * One element as a narrower class shows it, before the owner's overrides.
 * `parent` is its parent's own values.
 */
function adaptNode(
  node: PageNode,
  parent: PageNode | undefined,
  size: SizeClass,
  theme: ProjectTheme | undefined,
): PageNode {
  const limit = widthLimits[size];
  // A row that becomes a column here.
  const stacked =
    size === 'compact' &&
    parent?.type === 'rectangle' &&
    parent.layout.direction === 'horizontal' &&
    !scrollsSideways(parent);
  let next: PageNode = node;

  // Nothing is wider than the class allows: it fills its parent instead,
  // never growing past the width it was designed at.
  if (
    node.parentId !== null &&
    limit !== undefined &&
    !isShapePart(node, parent) &&
    node.width.mode === 'fixed' &&
    node.width.value > limit
  ) {
    next = {
      ...next,
      // Filling a line that scrolls would squeeze every copy into view.
      width: scrollsSideways(parent)
        ? { mode: 'fixed', value: limit }
        : { mode: 'fill', max: node.width.value },
      // An image that fills the width keeps its own proportions.
      ...(next.type === 'image' && { height: { mode: 'hug' } }),
      ...(next.position &&
        next.position.horizontal !== 'stretch' && {
          position: { ...next.position, horizontal: 'center', x: 0 },
        }),
    };
  }

  // In a row turned column, a child that filled the row's height keeps the
  // height it had there, or hugs its content when the row's height wasn't
  // fixed.
  if (stacked && next.height.mode === 'fill') {
    next = { ...next, height: rowHeight(parent) ?? { mode: 'hug' } };
  }

  const fontSize = next.appearance?.fontSize;

  if (fontSize !== undefined && scaledFontSize(fontSize, size) !== fontSize) {
    next = {
      ...next,
      appearance: {
        ...next.appearance,
        fontSize: scaledFontSize(fontSize, size),
      },
    };
  }

  if (next.type !== 'rectangle' || isShapePart(next, parent)) {
    return next;
  }

  const layout = adaptedLayout(next.layout, size, theme, scrollsSideways(next));
  // A column holds what the row held side by side, so a fixed height that
  // fitted the row gives way to the column's content.
  const flipped =
    next.layout.direction === 'horizontal' && layout.direction === 'vertical';

  return {
    ...next,
    layout,
    ...(flipped &&
      next.height.mode === 'fixed' &&
      next.parentId !== null && { height: { mode: 'hug' } }),
  };
}

/**
 * Whether a row's children no longer stay side by side in a narrower class, so
 * one that stays in view would cover those below it. A child that fills the
 * row shrinks instead of moving to the next line, as long as the others leave
 * it room in the class's narrowest window.
 */
function splitsRow(
  row: PageNode | undefined,
  adapted: PageNode | undefined,
  children: readonly PageNode[],
  size: SizeClass,
  theme: ProjectTheme | undefined,
) {
  if (row?.type !== 'rectangle' || adapted?.type !== 'rectangle') {
    return false;
  }

  const { direction, columns, wrap } = adapted.layout;
  const flowing = children.filter((child) => !child.hidden && !child.position);
  const { left, right } = paddingValue(adapted.layout.padding, theme);
  const { width } = adapted;
  const room =
    Math.min(
      sizeClasses[size].min,
      (width.mode === 'fixed' ? width.value : width.max) ?? Infinity,
      adapted.layout.contentWidth || Infinity,
    ) -
    left -
    right;
  const needed = flowing.reduce(
    (total, child) =>
      total +
      (child.width.mode === 'fixed'
        ? child.width.value
        : child.width.mode === 'relative'
          ? (child.width.percent * room) / 100
          : (child.width.min ?? 0)),
    Math.max(0, flowing.length - 1) * spacingValue(adapted.layout.gap, theme),
  );

  return (
    row.layout.direction === 'horizontal' &&
    (direction !== 'horizontal' ||
      columns !== row.layout.columns ||
      (wrap &&
        !row.layout.wrap &&
        (needed > room ||
          !flowing.some((child) => child.width.mode === 'fill'))))
  );
}

/** An adapted page whose elements scroll away where their row was split. */
function withoutSplitSticky(
  document: PageDocument,
  adapted: PageDocument,
  size: SizeClass,
  theme: ProjectTheme | undefined,
): PageDocument {
  if (!document.nodes.some((node) => node.sticky)) {
    return adapted;
  }

  return {
    ...adapted,
    nodes: adapted.nodes.map((node) =>
      node.sticky &&
      splitsRow(
        document.nodes.find((item) => item.id === node.parentId),
        adapted.nodes.find((item) => item.id === node.parentId),
        adapted.nodes.filter((item) => item.parentId === node.parentId),
        size,
        theme,
      )
        ? { ...node, sticky: false }
        : node,
    ),
  };
}

/**
 * A page's own values as another class starts from them. A desktop page in
 * a narrower class: rows wrap on tablets and become columns on phones,
 * elements wider than the class fill it instead, and large type and spacing
 * shrink. A phone page in a wider class keeps its content in a centered
 * column. Overrides apply on top, so the owner can undo any of it. Pages
 * that don't adapt come back unchanged. With the project's `theme`, a spread
 * row's token gap that would be drawn narrower than a stacked row needs is
 * widened like a numeric one.
 */
export function adaptDocument(
  document: PageDocument,
  size: SizeClass,
  base: BaseSizeClass,
  theme?: ProjectTheme,
): PageDocument {
  if (widens(document, size, base)) {
    return widenedDocument(document);
  }

  if (!adapts(document, size, base)) {
    return document;
  }

  const nodes = new Map(document.nodes.map((node) => [node.id, node]));
  const drawn = theme && adaptTheme(theme, size);

  const adapted = {
    ...document,
    nodes: document.nodes.map((node) =>
      adaptNode(
        node,
        node.parentId === null ? undefined : nodes.get(node.parentId),
        size,
        drawn,
      ),
    ),
  };

  return withoutSplitSticky(document, adapted, size, drawn);
}

/**
 * The theme an adapting page is drawn with in a narrower class: spacing
 * tokens and text styles shrink by the same rules as an element's own gaps,
 * padding and font sizes, so a page built from the theme adapts like one
 * built from numbers. Use it only where `adapts` holds for the page; classes
 * that don't shrink anything get the theme back unchanged.
 */
export function adaptTheme(theme: ProjectTheme, size: SizeClass): ProjectTheme {
  if (!spacingScale[size] && !fontScale[size]) {
    return theme;
  }

  return {
    ...theme,
    spacing: theme.spacing.map((token) => ({
      ...token,
      value: scaledLength(token.value, size),
    })),
    textStyles: theme.textStyles.map((token) => ({
      ...token,
      fontSize: scaledFontSize(token.fontSize, size),
    })),
  };
}
