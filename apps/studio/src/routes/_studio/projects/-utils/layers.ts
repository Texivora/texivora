import {
  anchoredPosition,
  emptyLayout,
  isShape,
  type PageDocument,
  type PageLayout,
  type PageNode,
  placedGeometry,
} from '@texivora/kernel';
import { selectionRoots } from './selection';

export type LayerBox = { x: number; y: number; width: number; height: number };

export type LayerBounds = Record<string, LayerBox>;

/**
 * A box measured on a zoomed canvas, to the nearest half pixel, so the noise
 * of scaling never ends up in a stored position.
 */
export function snappedBox(box: LayerBox): LayerBox {
  const snap = (value: number) => Math.round(value * 2) / 2;

  return {
    x: snap(box.x),
    y: snap(box.y),
    width: snap(box.width),
    height: snap(box.height),
  };
}

/** A node without an absolute position, so it flows in a stack. */
export function withoutPosition(node: PageNode): PageNode {
  const flowing = { ...node };
  delete flowing.position;

  return flowing;
}

/** Whether a node lays its children out freely rather than as a stack. */
export function isFree(node: PageNode | undefined) {
  return node?.type === 'rectangle' && node.layout.direction === 'free';
}

/**
 * A node moved to a box measured against its new parent, with a fixed size:
 * placed at the box in a free parent, flowing in a stack.
 */
export function placeNode(
  node: PageNode,
  parent: PageNode | undefined,
  box: LayerBox,
): PageNode {
  const geometry = placedGeometry({
    ...box,
    x: Math.max(0, box.x),
    y: Math.max(0, box.y),
  });

  return isFree(parent)
    ? { ...node, ...geometry }
    : {
        ...withoutPosition(node),
        width: geometry.width,
        height: geometry.height,
      };
}

/**
 * A node placed with its box at a point of its free parent, keeping its size
 * and anchors. The box and parent size are in logical pixels.
 */
export function positionAt(
  node: PageNode,
  box: LayerBox,
  parent: { width: number; height: number },
): PageNode {
  return {
    ...node,
    position: anchoredPosition(
      node.position ?? { horizontal: 'left', vertical: 'top' },
      box,
      parent,
    ),
  };
}

export function freePlacementNodes(
  document: PageDocument,
  parentId: string,
  bounds: LayerBounds,
) {
  const parent = document.nodes.find((node) => node.id === parentId);
  const origin = bounds[parentId];

  if (parent?.type !== 'rectangle' || isFree(parent) || !origin) {
    return [];
  }

  const free: PageNode = {
    ...parent,
    layout: { ...parent.layout, direction: 'free' },
  };

  return [
    free,
    ...document.nodes
      .filter((node) => node.parentId === parentId)
      .map((node) => {
        const box = bounds[node.id];

        return box
          ? placeNode(node, free, {
              ...box,
              x: box.x - origin.x,
              y: box.y - origin.y,
            })
          : node;
      }),
  ];
}

export function measureLayers(surface: HTMLElement): LayerBounds {
  const root = surface.querySelector<HTMLElement>(
    '[aria-label="Page bounds"]',
  )!;
  const origin = root.getBoundingClientRect();
  const scale = origin.width / root.offsetWidth || 1;

  return Object.fromEntries(
    [...surface.querySelectorAll<HTMLElement>('[data-element-id]')].map(
      (element) => {
        const box = element.getBoundingClientRect();

        return [
          element.dataset.elementId!,
          {
            x: (box.left - origin.left) / scale,
            y: (box.top - origin.top) / scale,
            width: box.width / scale,
            height: box.height / scale,
          },
        ];
      },
    ),
  );
}

export function groupLayers(
  document: PageDocument,
  ids: string[],
  bounds: LayerBounds,
) {
  const roots = selectionRoots(document, ids);

  const parentId = commonParent(document, roots);
  const origin = parentId ? bounds[parentId] : undefined;

  if (
    roots.length < 2 ||
    !parentId ||
    !origin ||
    roots.some((node) => !bounds[node.id])
  ) {
    return { document, ids };
  }

  const selected = new Set(roots.map((node) => node.id));
  const boxes = roots.map((node) => bounds[node.id]!);
  const x = Math.min(...boxes.map((box) => box.x));
  const y = Math.min(...boxes.map((box) => box.y));
  const id = crypto.randomUUID();
  const group = placeNode(
    {
      id,
      parentId,
      type: 'rectangle',
      name: 'Group',
      isGroup: true,
      layout: emptyLayout,
      width: { mode: 'hug' },
      height: { mode: 'hug' },
      text: '',
      appearance: { fill: 'transparent' },
    },
    document.nodes.find((node) => node.id === parentId),
    {
      x: x - origin.x,
      y: y - origin.y,
      width: Math.max(...boxes.map((box) => box.x + box.width)) - x,
      height: Math.max(...boxes.map((box) => box.y + box.height)) - y,
    },
  );
  // The grouped elements keep the order they painted in, even when they
  // came from different parents.
  const grouped = roots.map((node) => {
    const box = bounds[node.id]!;

    return placeNode({ ...node, parentId: id }, group, {
      ...box,
      x: box.x - x,
      y: box.y - y,
    });
  });
  const nodes = document.nodes.filter((node) => !selected.has(node.id));

  return {
    document: { ...document, nodes: [...nodes, ...grouped, group] },
    ids: [id],
  };
}

/** The nearest rectangle that contains every node, so a group stays inside it. */
function commonParent(document: PageDocument, nodes: PageNode[]) {
  const ancestors = (node: PageNode) => {
    const ids: string[] = [];
    let parent = document.nodes.find((item) => item.id === node.parentId);

    while (parent) {
      ids.push(parent.id);
      parent = document.nodes.find((item) => item.id === parent!.parentId);
    }

    return ids;
  };

  const [first, ...rest] = nodes.map(ancestors);

  return first?.find((id) => rest.every((ids) => ids.includes(id)));
}

export function ungroupLayers(
  document: PageDocument,
  ids: string[],
  bounds: LayerBounds,
) {
  const groups = selectionRoots(document, ids).filter(
    (node) =>
      ids.includes(node.id) && node.type === 'rectangle' && node.isGroup,
  );
  const groupIds = new Set(groups.map((node) => node.id));
  const children: string[] = [];
  const nodes = document.nodes
    .filter((node) => !groupIds.has(node.id))
    .map((node) => {
      const parent = groups.find((group) => group.id === node.parentId);
      const box = bounds[node.id];
      const origin = parent?.parentId ? bounds[parent.parentId] : undefined;

      if (!parent || !box || !origin) {
        return node;
      }

      children.push(node.id);

      return placeNode(
        { ...node, parentId: parent.parentId },
        document.nodes.find((item) => item.id === parent.parentId),
        { ...box, x: box.x - origin.x, y: box.y - origin.y },
      );
    });

  return { document: { ...document, nodes }, ids: children };
}

export function reorderLayer(
  document: PageDocument,
  id: string,
  targetId: string,
  placement: 'before' | 'after' | 'inside',
  bounds: LayerBounds,
) {
  const node = document.nodes.find((item) => item.id === id);
  const target = document.nodes.find((item) => item.id === targetId);

  if (
    !node?.parentId ||
    !target ||
    node.id === target.id ||
    (placement === 'inside' && target.type !== 'rectangle')
  ) {
    return document;
  }

  const parentId = placement === 'inside' ? target.id : target.parentId;
  const destination = document.nodes.find((item) => item.id === parentId);

  // Combined shapes only take shapes.
  if (
    destination?.type === 'rectangle' &&
    destination.operation &&
    !isShape(node, document.nodes)
  ) {
    return document;
  }

  let ancestor = document.nodes.find((item) => item.id === parentId);

  while (ancestor) {
    if (ancestor.id === node.id) {
      return document;
    }

    ancestor = document.nodes.find((item) => item.id === ancestor!.parentId);
  }

  if (!parentId) {
    return document;
  }

  const box = bounds[id];
  const parent = bounds[parentId];
  const moved =
    box && parent && node.parentId !== parentId
      ? placeNode(
          { ...node, parentId },
          document.nodes.find((item) => item.id === parentId),
          { ...box, x: box.x - parent.x, y: box.y - parent.y },
        )
      : { ...node, parentId };
  const nodes = document.nodes.filter((item) => item.id !== id);
  const index = nodes.findIndex((item) => item.id === targetId);
  nodes.splice(index + (placement === 'before' ? 0 : 1), 0, moved);

  return { ...document, nodes };
}

/**
 * Changes a rectangle's layout direction. Children of a stack flow, so they
 * lose their positions; children of a free container keep where they were
 * drawn, measured from the canvas.
 */
export function changeLayoutDirection(
  document: PageDocument,
  id: string,
  direction: PageLayout['direction'],
  bounds: LayerBounds,
): PageDocument {
  const node = document.nodes.find((item) => item.id === id);

  if (node?.type !== 'rectangle' || node.layout.direction === direction) {
    return document;
  }

  const placed =
    direction === 'free' ? freePlacementNodes(document, id, bounds) : [];
  const replacements = new Map(placed.map((item) => [item.id, item]));

  return {
    ...document,
    nodes: document.nodes.map((item) => {
      if (item.id === id) {
        return { ...node, layout: { ...node.layout, direction } };
      }

      if (item.parentId !== id) {
        return item;
      }

      return direction === 'free'
        ? (replacements.get(item.id) ?? item)
        : withoutPosition(item);
    }),
  };
}

/**
 * A length as the inspector shows it: at most two decimals, so values that
 * came from scaled canvas measurements stay readable.
 */
export function displayNumber(value: number) {
  return Math.round(value * 100) / 100;
}

/**
 * Moves nodes into a stack, before its flowing child at `index` or after the
 * last. The nodes keep their relative order and sizing modes and lose any
 * position, so they flow. Absolute children don't count towards the index.
 */
export function insertIntoStack(
  document: PageDocument,
  ids: string[],
  parentId: string,
  index: number,
): PageDocument {
  const parent = document.nodes.find((node) => node.id === parentId);
  const moving = new Set(ids);

  if (parent?.type !== 'rectangle' || isFree(parent)) {
    return document;
  }

  // A node can't move into itself or its own descendants.
  for (
    let ancestor: PageNode | undefined = parent;
    ancestor;
    ancestor = document.nodes.find((node) => node.id === ancestor!.parentId)
  ) {
    if (moving.has(ancestor.id)) {
      return document;
    }
  }

  const moved = document.nodes
    .filter((node) => moving.has(node.id) && node.parentId !== null)
    .map((node) => withoutPosition({ ...node, parentId }));

  if (!moved.length) {
    return document;
  }

  const nodes = document.nodes.filter((node) => !moving.has(node.id));
  const flowing = nodes.filter(
    (node) => node.parentId === parentId && !node.position,
  );
  const before = flowing[index];
  const lastChild = nodes.findLastIndex((node) => node.parentId === parentId);
  const at = before
    ? nodes.indexOf(before)
    : lastChild >= 0
      ? lastChild + 1
      : nodes.indexOf(parent) + 1;
  nodes.splice(at, 0, ...moved);

  return { ...document, nodes };
}

/**
 * A node placed in a free container: at the box, keeping its pins, with fill
 * sizes fixed at the box's size, since a free parent has no space to share.
 */
export function placeInFree(
  node: PageNode,
  box: LayerBox,
  parent: { width: number; height: number },
): PageNode {
  const fixed = (size: PageNode['width'], value: number) =>
    size.mode === 'fill'
      ? { mode: 'fixed' as const, value: Math.max(0.01, value) }
      : size;

  return positionAt(
    {
      ...node,
      width: fixed(node.width, box.width),
      height: fixed(node.height, box.height),
    },
    box,
    parent,
  );
}
