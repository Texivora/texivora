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
          // A radius from the theme stays the token it is.
          ...(typeof node.appearance?.radius === 'number' && {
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

/** The combined shapes an element is part of, outermost first. */
function shapeOwners(document: PageDocument, nodeId: string) {
  const owners: string[] = [];
  let node = document.nodes.find((item) => item.id === nodeId);

  while (node?.parentId) {
    const parent = document.nodes.find((item) => item.id === node!.parentId);

    if (parent?.type === 'rectangle' && parent.operation) {
      owners.unshift(parent.id);
    }

    node = parent;
  }

  return owners;
}

/**
 * The outermost combined shape an element is part of, or undefined when it
 * is not inside one.
 */
export function shapeOwner(document: PageDocument, nodeId: string) {
  return shapeOwners(document, nodeId)[0];
}

/**
 * The groups and combined shapes an element is inside, outermost first. They
 * take clicks on what they contain.
 */
function clickOwners(document: PageDocument, nodeId: string) {
  const owners: string[] = [];
  let node = document.nodes.find((item) => item.id === nodeId);

  while (node?.parentId) {
    const parent = document.nodes.find((item) => item.id === node!.parentId);

    if (
      parent?.type === 'rectangle' &&
      parent.parentId !== null &&
      (parent.operation || parent.isGroup)
    ) {
      owners.unshift(parent.id);
    }

    node = parent;
  }

  return owners;
}

/** Whether an element sits somewhere inside another. */
function isInside(document: PageDocument, nodeId: string, ancestorId: string) {
  let parentId = document.nodes.find((item) => item.id === nodeId)?.parentId;

  while (parentId) {
    if (parentId === ancestorId) {
      return true;
    }

    parentId = document.nodes.find((item) => item.id === parentId)?.parentId;
  }

  return false;
}

/**
 * What clicking an element selects. Elements inside a group or a combined
 * shape act as the whole of it, as in Figma, until one of them was chosen by
 * double-clicking, Ctrl/Cmd-clicking or from the layers; then clicks pick
 * between them. Nested groups and combined shapes open one level at a time.
 */
export function clickTarget(
  document: PageDocument,
  nodeId: string,
  selectedIds: string[],
) {
  const owners = clickOwners(document, nodeId);
  let level = owners[0];

  while (level) {
    const current = level;
    const entered = selectedIds.some(
      (id) => id !== current && isInside(document, id, current),
    );

    if (!entered) {
      return current;
    }

    // The clicked element's ancestor directly inside this combined shape.
    let child = nodeId;

    while (
      document.nodes.find((item) => item.id === child)?.parentId !== current
    ) {
      child = document.nodes.find((item) => item.id === child)!.parentId!;
    }

    if (!owners.includes(child)) {
      return child;
    }

    level = child;
  }

  return nodeId;
}

/**
 * What double-clicking an element selects: one level into the group a click
 * there selects, toward the element. Undefined when that is not a group.
 * Combined shapes pick their part under the pointer on the canvas instead.
 */
export function enterTarget(
  document: PageDocument,
  nodeId: string,
  selectedIds: string[],
) {
  const target = clickTarget(document, nodeId, selectedIds);
  const group = document.nodes.find((item) => item.id === target);

  if (target === nodeId || group?.type !== 'rectangle' || !group.isGroup) {
    return undefined;
  }

  let child = nodeId;

  while (
    document.nodes.find((item) => item.id === child)?.parentId !== target
  ) {
    child = document.nodes.find((item) => item.id === child)!.parentId!;
  }

  return child;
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
    !bounds ||
    node.width.mode !== 'fixed' ||
    node.height.mode !== 'fixed' ||
    node.position?.horizontal === 'stretch' ||
    node.position?.vertical === 'stretch'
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
        const resized = {
          ...node,
          width: { ...width, value: fitted.width },
          height: { ...height, value: fitted.height },
        };

        // In a stack, the flow places the shape; only its size changes.
        if (!position) {
          return resized;
        }

        return {
          ...resized,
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

      // Sizes relative to the shape, and stretched edges, would change with
      // its box, so the parts keep the size they resolve to now.
      return {
        ...item,
        width: { mode: 'fixed', value: box.width },
        height: { mode: 'fixed', value: box.height },
        position: anchoredPosition(
          {
            ...item.position,
            horizontal:
              item.position.horizontal === 'stretch'
                ? 'left'
                : item.position.horizontal,
            vertical:
              item.position.vertical === 'stretch'
                ? 'top'
                : item.position.vertical,
          },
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
