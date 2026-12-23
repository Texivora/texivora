import {
  type PageDocument,
  type PageNode,
  type ProjectTheme,
  paddingValue,
  spacingValue,
  stickyTop,
  typography,
} from '@texivora/kernel';
import { columnHeight, contentHeight, gridHeight } from './length';

/** The tallest a header that stays in view can be, in pixels. */
const maximumHeader = 320;

// Wider and taller than most fonts draw, so text is never taller than
// estimated. Chinese, Japanese and Korean characters are about square.
const characterWidth = 0.6;
const lineHeight = 1.5;

/** How wide text is on one line, and how tall in lines of a `width`. */
function textSize(
  text: string,
  node: PageNode,
  theme: ProjectTheme | undefined,
) {
  const type = typography(node.appearance, theme);
  const heading = node.type === 'text' && node.variant === 'heading';
  const size = type.fontSize ?? (heading ? 32 : 16);
  const lines = text.split('\n').map((line) =>
    [...line].reduce((width, character) => {
      const wide = character.codePointAt(0)! >= 0x2e80;

      return (
        width + size * (wide ? 1 : characterWidth) + (type.letterSpacing ?? 0)
      );
    }, 0),
  );

  return {
    width: Math.max(...lines),
    height: (width: number) =>
      lines.reduce(
        (count, line) =>
          count + Math.max(1, Math.ceil(line / Math.max(width, size))),
        0,
      ) *
      size *
      (type.lineHeight ?? lineHeight),
  };
}

/** A length kept within an element's own limits. */
function limited(length: number, { min = 0, max }: PageNode['width']) {
  return Math.max(min, Math.min(length, max ?? length));
}

/**
 * About how tall an element is drawn in a parent `available` pixels wide.
 * Unlike `contentHeight` it counts text and how it wraps, and rather more
 * than less, since the page cannot be measured before it is shown.
 */
function drawnHeight(
  document: PageDocument,
  element: PageNode,
  available: number,
  theme: ProjectTheme | undefined,
) {
  function flowing(node: PageNode) {
    return document.nodes.filter(
      (child) => child.parentId === node.id && !child.hidden && !child.position,
    );
  }

  /** How wide an element is when nothing makes it wrap. */
  function natural(node: PageNode): number {
    if (node.width.mode === 'fixed') {
      return node.width.value;
    }

    const border = 2 * (node.appearance?.borderWidth ?? 0);

    if (node.type === 'text') {
      return limited(
        textSize(node.text, node, theme).width + border,
        node.width,
      );
    }

    if (node.type !== 'rectangle') {
      return node.width.min ?? 0;
    }

    const { layout } = node;
    const { left, right } = paddingValue(layout.padding, theme);
    const widths =
      layout.direction === 'free' ? [] : flowing(node).map(natural);

    if (node.text) {
      widths.push(textSize(node.text, node, theme).width);
    }

    const gaps =
      Math.max(0, widths.length - 1) * spacingValue(layout.gap, theme);
    const content =
      layout.direction === 'horizontal'
        ? widths.reduce((total, width) => total + width, gaps)
        : Math.max(0, ...widths);

    return limited(content + left + right + border, node.width);
  }

  /** How wide an element is in a parent with `room` for it. */
  function widthIn(node: PageNode, room: number) {
    const { width } = node;

    return width.mode === 'fixed'
      ? width.value
      : limited(
          width.mode === 'relative'
            ? (width.percent * room) / 100
            : width.mode === 'fill'
              ? room
              : Math.min(natural(node), room),
          width,
        );
  }

  /** How tall a row's children are, on as many lines as they need. */
  function rowHeight(
    children: PageNode[],
    room: number,
    gap: number,
    wrap: boolean,
  ) {
    const lines: PageNode[][] = [[]];
    let used = 0;

    for (const child of children) {
      const width =
        child.width.mode === 'fill'
          ? (child.width.min ?? 0)
          : widthIn(child, room);

      if (wrap && lines.at(-1)!.length > 0 && used + gap + width > room) {
        lines.push([]);
        used = 0;
      }

      used += width + (lines.at(-1)!.length > 0 ? gap : 0);
      lines.at(-1)!.push(child);
    }

    const heights = lines.map((line) => {
      const fills = line.filter((child) => child.width.mode === 'fill');
      const taken = line
        .filter((child) => child.width.mode !== 'fill')
        .reduce(
          (total, child) => total + widthIn(child, room),
          (line.length - 1) * gap,
        );
      const share = Math.max(0, room - taken) / Math.max(1, fills.length);

      return Math.max(
        0,
        ...line.map((child) =>
          height(
            child,
            child.width.mode === 'fill'
              ? limited(share, child.width)
              : widthIn(child, room),
          ),
        ),
      );
    });

    return columnHeight(heights, undefined, gap);
  }

  /** How tall an element `width` pixels wide is. */
  function height(node: PageNode, width: number): number {
    if (node.height.mode === 'fixed') {
      return node.height.value;
    }

    const border = 2 * (node.appearance?.borderWidth ?? 0);

    if (node.type === 'text') {
      return limited(
        textSize(node.text, node, theme).height(width - border) + border,
        node.height,
      );
    }

    if (node.type === 'image') {
      // Its proportions are not known here; most are no taller than wide.
      return limited(node.height.mode === 'hug' ? width : 0, node.height);
    }

    if (node.type !== 'rectangle') {
      return node.height.min ?? 0;
    }

    const { layout } = node;
    const { top, right, bottom, left } = paddingValue(layout.padding, theme);
    const gap = spacingValue(layout.gap, theme);
    const room = Math.max(
      0,
      Math.min(width - border, layout.contentWidth || width) - left - right,
    );
    const children = layout.direction === 'free' ? [] : flowing(node);
    const label = node.text ? textSize(node.text, node, theme).height(room) : 0;
    let content: number;

    if (layout.direction === 'horizontal' && layout.columns !== undefined) {
      const column = (room - (layout.columns - 1) * gap) / layout.columns;

      content = gridHeight(
        children.map((child) => height(child, widthIn(child, column))),
        layout.oneLine ? undefined : layout.columns,
        gap,
      );
    } else if (layout.direction === 'horizontal') {
      content = rowHeight(children, room, gap, layout.wrap);
    } else {
      content = columnHeight(
        children.map((child) => height(child, widthIn(child, room))),
        layout.rows,
        gap,
      );
    }

    return Math.max(
      contentHeight(document, node.id, theme),
      limited(
        top +
          bottom +
          border +
          content +
          label +
          (label && children.length > 0 ? gap : 0),
        node.height,
      ),
    );
  }

  return height(element, widthIn(element, available));
}

/**
 * How much of a window at least `width` pixels wide a page's headers that stay
 * in view cover, so links to a section can stop below them. Taller elements
 * are not headers.
 */
export function headerHeight(
  document: PageDocument,
  width: number,
  theme: ProjectTheme | undefined,
) {
  const root = document.nodes.find((node) => node.parentId === null)!;

  if (root.type !== 'rectangle') {
    return 0;
  }

  const { left, right } = paddingValue(root.layout.padding, theme);
  const room =
    Math.min(width, root.layout.contentWidth || width) - left - right;
  const covered = document.nodes.flatMap((node) => {
    const top =
      node.parentId === root.id && !node.hidden
        ? stickyTop(node, root)
        : undefined;

    if (
      top === undefined ||
      top +
        (node.height.mode === 'fixed'
          ? node.height.value
          : (node.height.min ?? 0)) >
        maximumHeader
    ) {
      return [];
    }

    return [
      Math.min(maximumHeader, top + drawnHeight(document, node, room, theme)),
    ];
  });

  return Math.ceil(Math.max(0, ...covered));
}
