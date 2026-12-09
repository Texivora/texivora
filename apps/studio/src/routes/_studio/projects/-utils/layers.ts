import type { PageDocument, PageNode } from '@texivora/kernel';
import { selectionRoots } from './selection';

export type LayerBounds = Record<
  string,
  { x: number; y: number; width: number; height: number }
>;

export function freePlacementNodes(
  document: PageDocument,
  parentId: string,
  bounds: LayerBounds,
) {
  const parent = document.nodes.find((node) => node.id === parentId);
  const origin = bounds[parentId];

  if (parent?.type !== 'rectangle' || parent.layout === 'free' || !origin) {
    return [];
  }

  return [
    { ...parent, layout: 'free' as const },
    ...document.nodes
      .filter((node) => node.parentId === parentId)
      .map((node) => {
        const box = bounds[node.id];

        return box
          ? {
              ...node,
              x: Math.max(0, box.x - origin.x),
              y: Math.max(0, box.y - origin.y),
              width: { value: box.width, unit: 'px' as const },
              height: { value: box.height, unit: 'px' as const },
            }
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
  const group: PageNode = {
    id,
    parentId,
    type: 'rectangle',
    name: 'Group',
    isGroup: true,
    layout: 'free',
    x: x - origin.x,
    y: y - origin.y,
    width: {
      value: Math.max(...boxes.map((box) => box.x + box.width)) - x,
      unit: 'px',
    },
    height: {
      value: Math.max(...boxes.map((box) => box.y + box.height)) - y,
      unit: 'px',
    },
    gap: { value: 0, unit: 'px' },
    padding: { value: 0, unit: 'px' },
    text: '',
    appearance: { fill: 'transparent' },
  };
  const nodes = document.nodes.map((node) => {
    if (!selected.has(node.id)) {
      return node;
    }

    const box = bounds[node.id]!;

    return {
      ...node,
      parentId: id,
      x: box.x - x,
      y: box.y - y,
      width: { value: box.width, unit: 'px' as const },
      height: { value: box.height, unit: 'px' as const },
    };
  });

  return { document: { ...document, nodes: [...nodes, group] }, ids: [id] };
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

      return {
        ...node,
        parentId: parent.parentId,
        x: Math.max(0, box.x - origin.x),
        y: Math.max(0, box.y - origin.y),
        width: { value: box.width, unit: 'px' as const },
        height: { value: box.height, unit: 'px' as const },
      };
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
      ? {
          ...node,
          parentId,
          x: Math.max(0, box.x - parent.x),
          y: Math.max(0, box.y - parent.y),
          width: { value: box.width, unit: 'px' as const },
          height: { value: box.height, unit: 'px' as const },
        }
      : { ...node, parentId };
  const nodes = document.nodes.filter((item) => item.id !== id);
  const index = nodes.findIndex((item) => item.id === targetId);
  nodes.splice(index + (placement === 'before' ? 0 : 1), 0, moved);

  return { ...document, nodes };
}
