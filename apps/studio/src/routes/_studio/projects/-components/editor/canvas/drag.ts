import {
  isShape,
  type PageDocument,
  type PageNode,
  paddingValue,
} from '@texivora/kernel';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useDrag, useDragDropManager, useDrop } from 'react-dnd';
import { getEmptyImage } from 'react-dnd-html5-backend';
import { insertIntoStack, isFree, placeInFree } from '../../../-utils/layers';
import { selectionRoots } from '../../../-utils/selection';
import {
  inEdgeBand,
  insertionIndex,
  insertionLine,
  roundCoordinate,
  type ScreenBox,
  snapMovement,
} from './geometry';

export const canvasElementType = 'texivora-canvas-element';
export type CanvasDragItem = {
  cancelled?: boolean;
  /** The stack that will take the drop, if any, so the preview stops snapping. */
  insertingInto?: string | undefined;
  node: PageNode;
  page: HTMLElement;
  scope: string;
  scale: number;
  width: number;
  height: number;
  targets: { left: number; top: number; width: number; height: number }[];
  pageBounds: { left: number; top: number; right: number; bottom: number };
  nodes: {
    node: PageNode;
    left: number;
    top: number;
    width: number;
    height: number;
  }[];
};

/**
 * Whether a drop onto a rectangle inserts into its stack. Absolute children
 * of a stack move freely inside it instead, as in a free container.
 */
export function insertsIntoStack(node: PageNode, item: CanvasDragItem) {
  return (
    node.type === 'rectangle' &&
    !isFree(node) &&
    !item.nodes.every(
      (selected) =>
        selected.node.parentId === node.id && selected.node.position,
    )
  );
}

/**
 * The rectangle a drop at the pointer goes to, as the drop targets decide
 * near edges: the deepest rectangle under the pointer, unless the pointer is
 * in its edge band along a parent stack, in which case the parent takes it.
 * Read from the page itself, so it follows the pointer between drag events.
 */
export function dropReceiver(
  model: PageDocument,
  item: CanvasDragItem,
  pointer: { x: number; y: number },
) {
  let element = window.document
    .elementsFromPoint(pointer.x, pointer.y)
    .find(
      (candidate): candidate is HTMLElement =>
        candidate instanceof HTMLElement &&
        candidate.dataset.elementId !== undefined &&
        !item.nodes.some((selected) =>
          candidate.closest(`[data-element-id="${selected.node.id}"]`),
        ),
    );

  while (element) {
    const id = element.dataset.elementId;
    const node = model.nodes.find((candidate) => candidate.id === id);
    const parent = model.nodes.find(
      (candidate) => candidate.id === node?.parentId,
    );
    const nearEdge =
      parent?.type === 'rectangle' &&
      !isFree(parent) &&
      inEdgeBand(
        parent.layout.direction === 'horizontal' ? 'horizontal' : 'vertical',
        element.getBoundingClientRect(),
        pointer,
      );

    if (node?.type === 'rectangle' && !nearEdge) {
      return node.id;
    }

    element =
      element.parentElement?.closest<HTMLElement>('[data-element-id]') ??
      undefined;
  }

  return null;
}

/** The screen boxes of a stack's flowing children, except those moving. */
export function flowingBoxes(
  container: HTMLElement,
  model: PageDocument,
  parentId: string,
  moving: CanvasDragItem['nodes'],
): ScreenBox[] {
  return [
    ...container.querySelectorAll<HTMLElement>(':scope > [data-element-id]'),
  ]
    .filter((element) => {
      const child = model.nodes.find(
        (item) => item.id === element.dataset.elementId,
      );

      return (
        child?.parentId === parentId &&
        !child.position &&
        !moving.some((selected) => selected.node.id === child.id)
      );
    })
    .map((element) => element.getBoundingClientRect());
}

/**
 * A stack's children container on screen: its bounds, the canvas zoom, and
 * the content box inside its padding.
 */
export function stackFrame(
  container: HTMLElement,
  node: Extract<PageNode, { type: 'rectangle' }>,
) {
  const bounds = container.getBoundingClientRect();
  const scale = bounds.width / container.offsetWidth || 1;
  // As drawn, so padding bound to a theme token counts at its value.
  const style = getComputedStyle(container);
  const [top, right, bottom, left] = [
    style.paddingTop,
    style.paddingRight,
    style.paddingBottom,
    style.paddingLeft,
  ].map((value) => Number.parseFloat(value) || 0) as [
    number,
    number,
    number,
    number,
  ];

  return {
    bounds,
    scale,
    content: {
      left: bounds.left + left * scale,
      top: bounds.top + top * scale,
      width: Math.max(0, bounds.width - (left + right) * scale),
      height: Math.max(0, bounds.height - (top + bottom) * scale),
    },
  };
}

/**
 * Where a drop into a stack goes, and the line that shows it, in the
 * container's own pixels.
 */
export function stackInsertion(
  container: HTMLElement,
  model: PageDocument,
  node: Extract<PageNode, { type: 'rectangle' }>,
  item: CanvasDragItem,
  pointer: { x: number; y: number },
) {
  const direction =
    node.layout.direction === 'horizontal' ? 'horizontal' : 'vertical';
  const boxes = flowingBoxes(container, model, node.id, item.nodes);
  const index = insertionIndex(direction, boxes, pointer);
  const { bounds, scale, content } = stackFrame(container, node);
  const line = insertionLine(direction, boxes, index, content, pointer);

  return {
    index,
    line: {
      left: (line.left - bounds.left) / scale,
      top: (line.top - bounds.top) / scale,
      width: line.width / scale,
      height: line.height / scale,
    },
  };
}

export function useElementDrag({
  node,
  model,
  scope,
  enabled,
  onChange,
  onSelect,
  selectedIds,
  onSelection,
  onChangeDocument,
}: {
  node: PageNode;
  model: PageDocument;
  scope: string;
  enabled: boolean;
  onChange?: ((node: PageNode) => void) | undefined;
  onSelect: (id: string) => void;
  selectedIds: string[];
  onSelection?: ((ids: string[]) => void) | undefined;
  onChangeDocument?:
    | ((document: PageDocument, focusId: string) => void)
    | undefined;
}) {
  const source = useRef<HTMLDivElement | null>(null);
  const target = useRef<HTMLDivElement | null>(null);
  const [{ dragging }, drag, preview] = useDrag<
    CanvasDragItem,
    unknown,
    { dragging: boolean }
  >(
    () => ({
      type: canvasElementType,
      canDrag: enabled && node.parentId !== null,
      item: () => {
        const element = source.current!;
        const bounds = element.getBoundingClientRect();
        const root = model.nodes.find((item) => item.parentId === null)!;
        const page = element
          .closest('[data-page-surface]')!
          .querySelector<HTMLElement>('[aria-label="Page bounds"]')!;
        // Elements sit in the page's content column, which is narrower than
        // the page when it sets a content width.
        const pageBounds = (
          page.querySelector(`[data-node-children="${CSS.escape(root.id)}"]`) ??
          page
        ).getBoundingClientRect();
        const movingNodes = selectedIds.includes(node.id)
          ? selectionRoots(model, selectedIds)
          : [node];
        const surface = element.closest('[data-page-surface]')!;
        const targets = [
          ...surface.querySelectorAll<HTMLElement>('[data-element-id]'),
        ]
          .filter(
            (candidate) =>
              !movingNodes.some((selected) =>
                candidate.closest(`[data-element-id="${selected.id}"]`),
              ),
          )
          .map((candidate) => candidate.getBoundingClientRect())
          .map((box) => ({
            left: box.left,
            top: box.top,
            width: box.width,
            height: box.height,
          }));

        return {
          node,
          page,
          targets,
          pageBounds: {
            left: pageBounds.left,
            top: pageBounds.top,
            right: pageBounds.right,
            bottom:
              root.height.mode === 'hug'
                ? pageBounds.top +
                  100000 * (bounds.width / element.offsetWidth || 1)
                : pageBounds.bottom,
          },
          nodes: (selectedIds.includes(node.id)
            ? selectionRoots(model, selectedIds)
            : [node]
          ).map((item) => {
            const bounds = element
              .closest('[data-page-surface]')!
              .querySelector<HTMLElement>(`[data-element-id="${item.id}"]`)!
              .getBoundingClientRect();

            return {
              node: item,
              left: bounds.left,
              top: bounds.top,
              width: bounds.width,
              height: bounds.height,
            };
          }),
          scope,
          scale: bounds.width / element.offsetWidth || 1,
          width: bounds.width,
          height: bounds.height,
        };
      },
      collect: (monitor) => ({ dragging: monitor.isDragging() }),
    }),
    [node, model, scope, enabled, selectedIds, onChangeDocument, onChange],
  );
  const manager = useDragDropManager();
  const [line, setLine] = useState<ScreenBox | null>(null);

  /** Whether this rectangle can hold the moving elements at all. */
  function accepts(item: CanvasDragItem) {
    if (!enabled || node.type !== 'rectangle' || item.scope !== scope) {
      return false;
    }

    let ancestor: PageNode | undefined = node;

    while (ancestor) {
      if (item.nodes.some((selected) => selected.node.id === ancestor!.id)) {
        return false;
      }

      ancestor = model.nodes.find(
        (candidate) => candidate.id === ancestor!.parentId,
      );
    }

    // Combined shapes hold only shapes.
    return !(
      node.operation &&
      item.nodes.some((selected) => !isShape(selected.node, model.nodes))
    );
  }

  const [{ over, hovering }, drop] = useDrop<
    CanvasDragItem,
    { nodeId: string },
    { over: boolean; hovering: CanvasDragItem | null }
  >(
    () => ({
      accept: canvasElementType,
      canDrop: (item, monitor) => {
        if (!accepts(item)) {
          return false;
        }

        const parent = model.nodes.find((item) => item.id === node.parentId);
        const client = monitor.getClientOffset();

        // Near an edge along its parent stack, a drop goes beside this
        // rectangle, so the parent takes it.
        if (
          parent?.type === 'rectangle' &&
          !isFree(parent) &&
          source.current &&
          client &&
          inEdgeBand(
            parent.layout.direction === 'horizontal'
              ? 'horizontal'
              : 'vertical',
            source.current.getBoundingClientRect(),
            client,
          )
        ) {
          return false;
        }

        if (insertsIntoStack(node, item)) {
          return true;
        }

        const offset = monitor.getDifferenceFromInitialOffset();

        // Parts of a combined shape may reach past its fitted box, so
        // moving them within it keeps them inside.
        const withinShape =
          node.type === 'rectangle' &&
          node.operation !== undefined &&
          item.nodes.every((selected) => selected.node.parentId === node.id);

        if (
          node.parentId !== null &&
          !withinShape &&
          target.current &&
          offset
        ) {
          const bounds = target.current.getBoundingClientRect();
          const delta = snapMovement(
            item.pageBounds,
            item.nodes,
            item.targets,
            offset,
          );

          return item.nodes.every(
            (selected) =>
              selected.left + delta.x >= bounds.left &&
              selected.top + delta.y >= bounds.top,
          );
        }

        return true;
      },
      drop: (item, monitor) => {
        if (item.cancelled || monitor.didDrop() || !target.current) {
          return;
        }

        const pointer = monitor.getClientOffset();
        const initial = monitor.getInitialClientOffset();
        const origin = monitor.getInitialSourceClientOffset();

        if (!pointer || !initial || !origin) {
          return;
        }

        if (node.type === 'rectangle' && insertsIntoStack(node, item)) {
          const { index } = stackInsertion(
            target.current,
            model,
            node,
            item,
            pointer,
          );
          onChangeDocument?.(
            insertIntoStack(
              model,
              item.nodes.map((selected) => selected.node.id),
              node.id,
              index,
            ),
            item.node.id,
          );
          selectMoved(item);

          return { nodeId: item.node.id };
        }

        const bounds = target.current.getBoundingClientRect();
        const scale = bounds.width / target.current.offsetWidth || 1;
        // Combined shapes fit their outline, so their parts can start before
        // its box; elsewhere elements stay inside their parent.
        const least =
          node.type === 'rectangle' && node.operation !== undefined
            ? -100000
            : 0;
        const delta = snapMovement(item.pageBounds, item.nodes, item.targets, {
          x: pointer.x - initial.x,
          y: pointer.y - initial.y,
        });
        const nodes = item.nodes.map((selected) =>
          placeInFree(
            { ...selected.node, parentId: node.id },
            {
              x: roundCoordinate(
                Math.min(
                  100000,
                  Math.max(
                    least,
                    (selected.left + delta.x - bounds.left) / scale,
                  ),
                ),
              ),
              y: roundCoordinate(
                Math.min(
                  100000,
                  Math.max(
                    least,
                    (selected.top + delta.y - bounds.top) / scale,
                  ),
                ),
              ),
              width: selected.width / scale,
              height: selected.height / scale,
            },
            {
              width: target.current!.offsetWidth,
              height: target.current!.offsetHeight,
            },
          ),
        );

        if (onChangeDocument) {
          onChangeDocument(
            {
              ...model,
              nodes: model.nodes.map(
                (item) => nodes.find((moved) => moved.id === item.id) ?? item,
              ),
            },
            item.node.id,
          );
        } else if (nodes[0]) {
          onChange?.(nodes[0]);
        }

        selectMoved(item);

        return { nodeId: item.node.id };
      },
      collect: (monitor) => {
        const item = monitor.getItem<CanvasDragItem | null>();

        // Every stack under the pointer watches it, since a child's edge can
        // hand the drop to its parent without the hovered targets changing.
        return {
          over: monitor.isOver({ shallow: true }) && monitor.canDrop(),
          hovering:
            item &&
            monitor.isOver() &&
            insertsIntoStack(node, item) &&
            accepts(item)
              ? item
              : null,
        };
      },
    }),
    [
      node,
      model,
      scope,
      enabled,
      onChange,
      onSelect,
      onChangeDocument,
      onSelection,
    ],
  );

  function selectMoved(item: CanvasDragItem) {
    if (item.nodes.length > 1 && onSelection) {
      onSelection(item.nodes.map((selected) => selected.node.id));
    } else {
      onSelect(item.node.id);
    }
  }

  // The drop targets only hear about the pointer when it crosses into
  // another element, so the line follows the pointer itself.
  useEffect(() => {
    if (!hovering || node.type !== 'rectangle') {
      setLine(null);

      return;
    }

    const monitor = manager.getMonitor();

    function follow() {
      const pointer = monitor.getClientOffset();
      const container = target.current;

      if (
        !hovering ||
        !pointer ||
        !container ||
        node.type !== 'rectangle' ||
        dropReceiver(model, hovering, pointer) !== node.id
      ) {
        if (hovering?.insertingInto === node.id) {
          hovering.insertingInto = undefined;
        }

        setLine(null);

        return;
      }

      const next = stackInsertion(
        container,
        model,
        node,
        hovering,
        pointer,
      ).line;
      hovering.insertingInto = node.id;
      setLine((current) =>
        current &&
        current.left === next.left &&
        current.top === next.top &&
        current.width === next.width &&
        current.height === next.height
          ? current
          : next,
      );
    }

    follow();
    const unsubscribe = monitor.subscribeToOffsetChange(follow);

    return () => {
      unsubscribe();

      if (hovering.insertingInto === node.id) {
        hovering.insertingInto = undefined;
      }
    };
  }, [hovering, manager, model, node]);
  const sourceRef = useCallback(
    (element: HTMLDivElement | null) => {
      source.current = element;
      drag(enabled && node.parentId !== null ? element : null);

      if (element) {
        preview(getEmptyImage(), { captureDraggingState: true });
      }
    },
    [drag, preview, enabled, node.parentId],
  );
  const targetRef = useCallback(
    (element: HTMLDivElement | null) => {
      target.current = element;
      drop(element);
    },
    [drop],
  );

  return { sourceRef, targetRef, dragging, over, line };
}
