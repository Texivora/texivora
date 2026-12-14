import {
  type PageDocument,
  type PageNode,
  type PagePosition,
  type PageSize,
  type ProjectTheme,
  radiusValue,
  type ShapeOperation,
} from '@texivora/kernel';
import paper from 'paper/dist/paper-core';

type Size = { width: number; height: number };
type Box = Size & { x: number; y: number };

type PathItem = paper.PathItem;
/** Paper.js writes path data at a chosen precision, which its types omit. */
type PathData = { getPathData(matrix: null, precision: number): string };

let scope: typeof paper | undefined;

/**
 * Paper.js keeps its classes on a scope, which needs a project before it can
 * make paths. Paths here are never inserted into it, so it stays empty.
 */
function shapes() {
  if (!scope) {
    paper.setup(new paper.Size(1, 1));
    scope = paper;
  }

  return scope;
}

function length(size: PageSize, available: number) {
  switch (size.mode) {
    case 'fixed':
      return size.value;
    case 'relative':
      return (size.percent * available) / 100;
    case 'fill':
      return available;
    case 'hug':
      return size.min ?? 0;
  }
}

/** Where a shape sits in its combined shape, following its anchors. */
export function shapeBox(node: PageNode, parent: Size): Box {
  const position: Omit<PagePosition, 'mode'> = node.position ?? {
    x: 0,
    y: 0,
    horizontal: 'left' as const,
    vertical: 'top' as const,
  };
  const width =
    position.horizontal === 'stretch'
      ? parent.width - position.x - (position.right ?? position.x)
      : length(node.width, parent.width);
  const height =
    position.vertical === 'stretch'
      ? parent.height - position.y - (position.bottom ?? position.y)
      : length(node.height, parent.height);

  function start(
    anchor: string,
    offset: number,
    size: number,
    available: number,
  ) {
    if (anchor === 'right' || anchor === 'bottom') {
      return available - offset - size;
    }

    if (anchor === 'center') {
      return available / 2 + offset - size / 2;
    }

    return offset;
  }

  return {
    x: start(position.horizontal, position.x, width, parent.width),
    y: start(position.vertical, position.y, height, parent.height),
    width: Math.max(0, width),
    height: Math.max(0, height),
  };
}

/** A shape's outline as it sits in its combined shape, turned if rotated. */
function outline(
  document: PageDocument,
  node: PageNode,
  size: Size,
  theme: ProjectTheme | undefined,
): PathItem | undefined {
  const box = shapeBox(node, size);
  const path = upright(document, node, box, theme);

  if (path && node.rotation) {
    const { Point } = shapes();
    path.rotate(
      node.rotation,
      new Point(box.x + box.width / 2, box.y + box.height / 2),
    );
  }

  return path;
}

function upright(
  document: PageDocument,
  node: PageNode,
  box: Box,
  theme: ProjectTheme | undefined,
): PathItem | undefined {
  const { Path, Point, Rectangle, Size: PaperSize } = shapes();

  if (node.type === 'circle') {
    return new Path.Ellipse({
      rectangle: new Rectangle(box.x, box.y, box.width, box.height),
      insert: false,
    });
  }

  if (node.type === 'rectangle' && node.operation) {
    const nested = combine(document, node, theme);
    nested?.translate(new Point(box.x, box.y));

    return nested;
  }

  const radius = Math.min(
    radiusValue(node.appearance?.radius, theme) ?? 0,
    box.width / 2,
    box.height / 2,
  );

  return new Path.Rectangle({
    rectangle: new Rectangle(box.x, box.y, box.width, box.height),
    radius: new PaperSize(radius, radius),
    insert: false,
  });
}

function combine(
  document: PageDocument,
  node: PageNode,
  theme: ProjectTheme | undefined,
): PathItem | undefined {
  if (node.type !== 'rectangle' || !node.operation) {
    return undefined;
  }

  const size = {
    width: length(node.width, 0),
    height: length(node.height, 0),
  };
  const [first, ...rest] = document.nodes
    .filter((child) => child.parentId === node.id)
    .map((child) => outline(document, child, size, theme))
    .filter((path) => path !== undefined);

  if (!first || rest.length === 0) {
    return first;
  }

  const options = { insert: false };

  switch (node.operation) {
    case 'union':
      return first.unite(rest, options);
    case 'subtract':
      return first.subtract(rest, options);
    case 'intersect':
      return first.intersect(rest, options);
    case 'exclude':
      return first.exclude(rest, options);
  }
}

/**
 * SVG path data for the outline of a combined shape, in its own coordinates.
 * Its shapes join in document order, so the bottom shape is the one the
 * others are subtracted from. Paper.js does the geometry on exact curves.
 * A node that is not a combined shape has no outline.
 */
export function shapePath(
  document: PageDocument,
  nodeId: string,
  theme?: ProjectTheme,
) {
  const node = document.nodes.find((item) => item.id === nodeId);
  const path = node && combine(document, node, theme);

  return path ? (path as unknown as PathData).getPathData(null, 2) : '';
}

/**
 * The box the outline of a combined shape covers, in its own coordinates,
 * or undefined when it covers nothing. Subtracting or intersecting usually
 * leaves less than the shapes covered before.
 */
export function shapeBounds(
  document: PageDocument,
  nodeId: string,
  theme?: ProjectTheme,
) {
  const node = document.nodes.find((item) => item.id === nodeId);
  const path = node && combine(document, node, theme);

  if (!path || path.isEmpty() || path.bounds.width <= 0) {
    return undefined;
  }

  const { x, y, width, height } = path.bounds;

  return { x, y, width, height };
}
