import {
  isShape,
  type PageDocument,
  type ShapeOperation,
  shapeOperation,
} from '@texivora/kernel';
import { groupLayers, type LayerBounds } from './layers';
import { selectionRoots } from './selection';

export type ShapeAction = `shape-${ShapeOperation}`;

export const shapeLabels: Record<ShapeOperation, string> = {
  union: 'Union',
  subtract: 'Subtract',
  intersect: 'Intersect',
  exclude: 'Exclude',
};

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
