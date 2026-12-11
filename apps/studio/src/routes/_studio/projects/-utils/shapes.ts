import {
  anchoredPosition,
  isShape,
  type PageDocument,
  type PageNode,
  type PageSize,
  type ShapeOperation,
  shapeOperation,
} from '@texivora/kernel';
import { shapeBounds, shapeBox } from '@texivora/page-renderer';
import { groupLayers, type LayerBounds } from './layers';
import { selectionRoots } from './selection';

export type ShapeAction = `shape-${ShapeOperation}`;

export const shapeLabels: Record<ShapeOperation, string> = {
  union: 'Union',
  subtract: 'Subtract',
  intersect: 'Intersect',
  exclude: 'Exclude',
};

/** Resizing a combined shape scales its editable operands with its box. */
export function resizeCombinedShape(document: PageDocument, next: PageNode) {
  const previous = document.nodes.find((node) => node.id === next.id);
  const replacements = new Map([[next.id, next]]);

  if (
    previous?.type === 'rectangle' &&
    previous.operation &&
    previous.width.mode === 'fixed' &&
    previous.height.mode === 'fixed' &&
    next.width.mode === 'fixed' &&
    next.height.mode === 'fixed'
  ) {
    const x = next.width.value / previous.width.value;
    const y = next.height.value / previous.height.value;

    function scaleChildren(parentId: string) {
      for (const node of document.nodes.filter(
        (item) => item.parentId === parentId,
      )) {
        replacements.set(node.id, {
          ...node,
          width: scaleShapeSize(node.width, x),
          height: scaleShapeSize(node.height, y),
          ...(node.position && {
            position: {
              ...node.position,
              x: node.position.x * x,
              y: node.position.y * y,
            },
          }),
          ...(node.appearance?.radius !== undefined && {
            appearance: {
              ...node.appearance,
              radius: node.appearance.radius * Math.min(x, y),
            },
          }),
        });
        scaleChildren(node.id);
      }
    }

    if (x !== 1 || y !== 1) {
      scaleChildren(next.id);
    }
  }

  return {
    ...document,
    nodes: document.nodes.map((node) => replacements.get(node.id) ?? node),
  };
}

/** Percentages already follow the scaled parent; fixed lengths scale once. */
function scaleShapeSize(size: PageSize, scale: number): PageSize {
  return {
    ...size,
    ...(size.mode === 'fixed' && { value: size.value * scale }),
    ...(size.min !== undefined && { min: size.min * scale }),
    ...(size.max !== undefined && { max: size.max * scale }),
  };
}

/** The operation a shape action applies. */
export function shapeOperationOf(action: ShapeAction) {
  return action.slice('shape-'.length) as ShapeOperation;
}

/**
 * The outermost combined shape an element is part of, or undefined when it
 * is not inside one.
 */
export function shapeOwner(document: PageDocument, nodeId: string) {
  let owner: string | undefined;
  let node = document.nodes.find((item) => item.id === nodeId);

  while (node?.parentId) {
    const parent = document.nodes.find((item) => item.id === node!.parentId);

    if (parent?.type === 'rectangle' && parent.operation) {
      owner = parent.id;
    }

    node = parent;
  }

  return owner;
}

/**
 * What clicking an element selects. Shapes inside a combined shape act as
 * the whole shape, as in Figma, until one of them was chosen by
 * double-clicking or from the layers; then clicks pick between them.
 */
export function clickTarget(
  document: PageDocument,
  nodeId: string,
  selectedIds: string[],
) {
  const owner = shapeOwner(document, nodeId);

  if (
    !owner ||
    selectedIds.some((id) => id !== owner && shapeOwner(document, id) === owner)
  ) {
    return nodeId;
  }

  return owner;
}

/** Whether a selection action combines shapes. */
export function isShapeAction(action: string): action is ShapeAction {
  return (
    action.startsWith('shape-') &&
    shapeOperation.safeParse(action.slice('shape-'.length)).success
  );
}

/**
 * Whether the selection can become a combined shape: two or more rectangles
 * without children, circles or combined shapes.
 */
export function canCombine(document: PageDocument, ids: string[]) {
  const roots = selectionRoots(document, ids);

  return (
    roots.length >= 2 && roots.every((node) => isShape(node, document.nodes))
  );
}

/**
 * Combines the selected shapes into one outline, the way groups wrap their
 * children: the shapes stay editable inside it. The result takes the bottom
 * shape's fill and border, as Figma does. `bounds` are page-relative boxes
 * from the canvas.
 */
export function combineLayers(
  document: PageDocument,
  ids: string[],
  operation: ShapeOperation,
  bounds: LayerBounds,
) {
  if (!canCombine(document, ids)) {
    return { document, ids };
  }

  const bottom = selectionRoots(document, ids)[0]!;
  const grouped = groupLayers(document, ids, bounds);
  const id = grouped.ids[0];

  if (grouped.document === document || !id) {
    return { document, ids };
  }

  const { fill, borderColor, borderWidth } = bottom.appearance ?? {};

  return {
    document: {
      ...grouped.document,
      nodes: grouped.document.nodes.map((node) => {
        if (node.id !== id || node.type !== 'rectangle') {
          return node;
        }

        // Unnamed, the layer is labelled by its operation as that changes.
        const { name: _name, ...rest } = node;

        return {
          ...rest,
          operation,
          appearance: {
            fill: fill ?? '#e2e8f0',
            ...(borderWidth ? { borderColor, borderWidth } : {}),
          },
        };
      }),
    },
    ids: [id],
  };
}

/** Below this, a combined shape already fits its outline. */
const fitTolerance = 0.01;

/** How far a combined shape's own offset moves when its box changes. */
function offsetShift(
  anchor: string,
  start: number,
  size: number,
  previousSize: number,
) {
  if (anchor === 'right' || anchor === 'bottom') {
    return previousSize - start - size;
  }

  if (anchor === 'center') {
    return start + size / 2 - previousSize / 2;
  }

  return start;
}

/**
 * Fits one combined shape's box to its outline, so it selects and moves by
 * the shape it makes rather than by the shapes it was made from. The shapes
 * inside move the other way, so nothing moves on the page.
 */
function fitCombinedShape(document: PageDocument, id: string) {
  const node = document.nodes.find((item) => item.id === id);
  const bounds = shapeBounds(document, id);

  if (
    node?.type !== 'rectangle' ||
    !node.position ||
    !bounds ||
    node.width.mode !== 'fixed' ||
    node.height.mode !== 'fixed' ||
    node.position.horizontal === 'stretch' ||
    node.position.vertical === 'stretch'
  ) {
    return document;
  }

  const width = node.width;
  const height = node.height;
  const size = { width: width.value, height: height.value };

  if (
    Math.abs(bounds.x) < fitTolerance &&
    Math.abs(bounds.y) < fitTolerance &&
    Math.abs(bounds.width - size.width) < fitTolerance &&
    Math.abs(bounds.height - size.height) < fitTolerance
  ) {
    return document;
  }

  const fitted = { width: bounds.width, height: bounds.height };
  const { position } = node;

  return {
    ...document,
    nodes: document.nodes.map((item): PageNode => {
      if (item.id === id) {
        return {
          ...node,
          width: { ...width, value: fitted.width },
          height: { ...height, value: fitted.height },
          position: {
            ...position,
            x:
              position.x +
              offsetShift(
                position.horizontal,
                bounds.x,
                bounds.width,
                size.width,
              ),
            y:
              position.y +
              offsetShift(
                position.vertical,
                bounds.y,
                bounds.height,
                size.height,
              ),
          },
        };
      }

      if (item.parentId !== id || !item.position) {
        return item;
      }

      const box = shapeBox(item, size);

      return {
        ...item,
        position: anchoredPosition(
          item.position,
          { ...box, x: box.x - bounds.x, y: box.y - bounds.y },
          fitted,
        ),
      };
    }),
  };
}

/** How deep an element sits in the page, the root being 0. */
function depth(document: PageDocument, node: PageNode) {
  let level = 0;
  let parentId = node.parentId;

  while (parentId) {
    level += 1;
    parentId =
      document.nodes.find((item) => item.id === parentId)?.parentId ?? null;
  }

  return level;
}

/**
 * Fits every combined shape on a page to its outline, innermost first,
 * after any change that may have reshaped one.
 */
export function fitCombinedShapes(document: PageDocument) {
  return document.nodes
    .filter((node) => node.type === 'rectangle' && node.operation)
    .sort((a, b) => depth(document, b) - depth(document, a))
    .reduce((page, node) => fitCombinedShape(page, node.id), document);
}
