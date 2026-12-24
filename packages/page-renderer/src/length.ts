import {
  type PageDocument,
  type PageNode,
  type PageSize,
  type ProjectTheme,
  paddingValue,
  spacingValue,
} from '@texivora/kernel';

/** The design board size pages are drawn on. */
export const designBoard = { width: 1200, height: 800 };

/** The smallest height a size allows, used as a hug element's starting height. */
function baseHeight(size: PageSize, parentHeight: number) {
  return size.mode === 'fixed'
    ? size.value
    : size.mode === 'relative'
      ? (size.percent * parentHeight) / 100
      : size.mode === 'fill'
        ? parentHeight
        : (size.min ?? 0);
}

/**
 * The height of a row's children: the tallest of them, or for a grid the
 * tallest of each line, with the gap between lines.
 */
export function gridHeight(
  heights: number[],
  columns: number | undefined,
  gap: number,
) {
  if (columns === undefined) {
    return Math.max(0, ...heights);
  }

  let total = 0;

  for (let start = 0; start < heights.length; start += columns) {
    total += Math.max(...heights.slice(start, start + columns));
  }

  return total + Math.max(0, Math.ceil(heights.length / columns) - 1) * gap;
}

/**
 * The height of a column's children, or of the columns it splits into: each
 * line is as tall as the tallest child on it in any column.
 */
export function columnHeight(
  heights: number[],
  rows: number | undefined,
  gap: number,
) {
  const count = Math.min(heights.length, rows ?? heights.length);
  let total = Math.max(0, count - 1) * gap;

  for (let line = 0; line < count; line += 1) {
    total += Math.max(...heights.filter((_, index) => index % count === line));
  }

  return total;
}

/**
 * The height an element needs to contain its descendants, for a root or free
 * container that hugs its content. Absolutely placed children never stretch
 * their parent in CSS, so the renderer sets this height explicitly.
 */
export function contentHeight(
  document: PageDocument,
  nodeId: string,
  theme?: ProjectTheme,
) {
  const node = document.nodes.find((item) => item.id === nodeId)!;
  const base = baseHeight(node.height, designBoard.height);

  if (node.type !== 'rectangle' || node.height.mode !== 'hug') {
    return base;
  }

  return Math.min(110000, contentBottom(document, node, base, theme));
}

/**
 * How far down an element's contents reach, whatever height it was drawn at.
 * Children sized by their parent count only for what they hold.
 */
export function contentReach(
  document: PageDocument,
  nodeId: string,
  theme?: ProjectTheme,
) {
  const node = document.nodes.find((item) => item.id === nodeId)!;

  return Math.min(110000, contentBottom(document, node, 0, theme));
}

/** How far down an element at least `start` tall reaches with its contents. */
function contentBottom(
  document: PageDocument,
  node: PageNode,
  start: number,
  theme: ProjectTheme | undefined,
) {
  function bottom(parent: PageNode, height: number): number {
    if (parent.type !== 'rectangle') {
      return height;
    }

    const { layout } = parent;
    // Hidden children take no space.
    const children = document.nodes.filter(
      (child) => child.parentId === parent.id && !child.hidden,
    );
    const extent = (child: PageNode) =>
      bottom(child, baseHeight(child.height, height));
    const flowing = children.filter(
      (child) => layout.direction !== 'free' && !child.position,
    );
    const placed = children
      .filter((child) => !flowing.includes(child))
      .map((child) => (child.position?.y ?? 0) + extent(child));
    const { top: paddingTop, bottom: paddingBottom } = paddingValue(
      layout.padding,
      theme,
    );
    const padding = paddingTop + paddingBottom;
    const gap = spacingValue(layout.gap, theme);
    const flow =
      layout.direction === 'vertical'
        ? columnHeight(flowing.map(extent), layout.rows, gap)
        : gridHeight(
            flowing.map(extent),
            layout.oneLine ? undefined : layout.columns,
            gap,
          );

    const content = Math.max(
      height,
      layout.direction === 'free' ? 0 : padding + flow,
      ...placed.map((end) => end + paddingBottom),
    );

    // What scrolls or hides inside an element does not reach past it.
    if (parent !== node && (layout.scroll || layout.clip)) {
      return parent.height.mode === 'hug'
        ? Math.min(content, parent.height.max ?? content)
        : height;
    }

    return content;
  }

  return bottom(node, start);
}
