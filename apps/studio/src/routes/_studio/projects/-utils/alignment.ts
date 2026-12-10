import type { PageDocument, PageNode } from '@texivora/kernel';
import {
  isFree,
  type LayerBounds,
  type LayerBox,
  positionAt,
  snappedBox,
} from './layers';
import { selectionRoots } from './selection';

export type Alignment =
  | 'left'
  | 'center'
  | 'right'
  | 'top'
  | 'middle'
  | 'bottom';

export type Distribution = 'horizontal' | 'vertical';

export type ArrangeAction = `align-${Alignment}` | `distribute-${Distribution}`;

/** Whether a selection action aligns or distributes elements. */
export function isArrangeAction(action: string): action is ArrangeAction {
  return /^(align-(left|center|right|top|middle|bottom)|distribute-(horizontal|vertical))$/.test(
    action,
  );
}

/** How many selected elements alignment can move. */
export function arrangeableCount(document: PageDocument, ids: string[]) {
  return selectionRoots(document, ids).filter(
    (node) =>
      node.position !== undefined ||
      isFree(document.nodes.find((item) => item.id === node.parentId)),
  ).length;
}

/** Selected elements that sit at a position rather than in a stack's flow. */
function placedSelection(
  document: PageDocument,
  ids: string[],
  bounds: LayerBounds,
) {
  return selectionRoots(document, ids).filter((node) => {
    const parent = document.nodes.find((item) => item.id === node.parentId);

    return (
      (node.position !== undefined || isFree(parent)) &&
      bounds[node.id] !== undefined &&
      bounds[node.parentId!] !== undefined
    );
  });
}

function union(boxes: LayerBox[]): LayerBox {
  const left = Math.min(...boxes.map((box) => box.x));
  const top = Math.min(...boxes.map((box) => box.y));

  return {
    x: left,
    y: top,
    width: Math.max(...boxes.map((box) => box.x + box.width)) - left,
    height: Math.max(...boxes.map((box) => box.y + box.height)) - top,
  };
}

function aligned(box: LayerBox, target: LayerBox, alignment: Alignment) {
  switch (alignment) {
    case 'left':
      return { ...box, x: target.x };
    case 'center':
      return { ...box, x: target.x + (target.width - box.width) / 2 };
    case 'right':
      return { ...box, x: target.x + target.width - box.width };
    case 'top':
      return { ...box, y: target.y };
    case 'middle':
      return { ...box, y: target.y + (target.height - box.height) / 2 };
    case 'bottom':
      return { ...box, y: target.y + target.height - box.height };
  }
}

/** Page-relative boxes for each element, spread evenly along an axis. */
function distributed(
  nodes: PageNode[],
  bounds: LayerBounds,
  distribution: Distribution,
) {
  const start = distribution === 'horizontal' ? 'x' : 'y';
  const size = distribution === 'horizontal' ? 'width' : 'height';
  const sorted = [...nodes].sort(
    (a, b) => bounds[a.id]![start] - bounds[b.id]![start],
  );
  const first = bounds[sorted[0]!.id]!;
  const last = bounds[sorted.at(-1)!.id]!;
  const used = sorted.reduce((sum, node) => sum + bounds[node.id]![size], 0);
  const gap =
    (last[start] + last[size] - first[start] - used) / (sorted.length - 1);
  let next = first[start];

  return new Map(
    sorted.map((node) => {
      const box = { ...bounds[node.id]!, [start]: next };
      next += box[size] + gap;

      return [node.id, box];
    }),
  );
}

/**
 * Aligns or distributes the selected elements. One element aligns to its
 * parent; several align to the box around them. Distributing needs three or
 * more. Elements in a stack's flow are left alone, and every element keeps its
 * anchors. `bounds` are page-relative boxes from the canvas.
 */
export function arrangeLayers(
  document: PageDocument,
  ids: string[],
  action: ArrangeAction,
  measured: LayerBounds,
): PageDocument {
  const bounds = Object.fromEntries(
    Object.entries(measured).map(([id, box]) => [id, snappedBox(box)]),
  );
  const nodes = placedSelection(document, ids, bounds);
  const [kind, value] = action.split('-') as [string, string];

  if (!nodes.length || (kind === 'distribute' && nodes.length < 3)) {
    return document;
  }

  const boxes =
    kind === 'distribute'
      ? distributed(nodes, bounds, value as Distribution)
      : new Map(
          nodes.map((node) => [
            node.id,
            aligned(
              bounds[node.id]!,
              nodes.length === 1
                ? bounds[node.parentId!]!
                : union(nodes.map((item) => bounds[item.id]!)),
              value as Alignment,
            ),
          ]),
        );
  const moved = new Map(
    nodes.map((node) => {
      const box = boxes.get(node.id)!;
      const parent = bounds[node.parentId!]!;

      return [
        node.id,
        positionAt(
          node,
          { ...box, x: box.x - parent.x, y: box.y - parent.y },
          parent,
        ),
      ];
    }),
  );

  return {
    ...document,
    nodes: document.nodes.map((node) => moved.get(node.id) ?? node),
  };
}
