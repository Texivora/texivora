import { isShape, type PageDocument, type PageNode } from '@texivora/kernel';
import { useCallback, useRef } from 'react';
import { useDrag, useDrop } from 'react-dnd';
import { getEmptyImage } from 'react-dnd-html5-backend';
import {
  freePlacementNodes,
  measureLayers,
  positionAt,
} from '../../../-utils/layers';
import { selectionRoots } from '../../../-utils/selection';
import { roundCoordinate, snapMovement } from './geometry';

export const canvasElementType = 'texivora-canvas-element';
export type CanvasDragItem = {
  cancelled?: boolean;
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

export function useElementDrag({
  node,
  model,
  scope,
  enabled,
  onChange,
  onSelect,
  selectedIds,
  onSelection,
  onChangeNodes,
}: {
  node: PageNode;
  model: PageDocument;
  scope: string;
  enabled: boolean;
  onChange?: ((node: PageNode) => void) | undefined;
  onSelect: (id: string) => void;
  selectedIds: string[];
  onSelection?: ((ids: string[]) => void) | undefined;
  onChangeNodes?: ((nodes: PageNode[]) => void) | undefined;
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
        const pageBounds = element
          .closest('[data-page-surface]')!
          .querySelector('[aria-label="Page bounds"]')!
          .getBoundingClientRect();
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
        const root = model.nodes.find((item) => item.parentId === null)!;

        return {
          node,
          page: surface.querySelector<HTMLElement>(
            '[aria-label="Page bounds"]',
          )!,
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
    [node, model, scope, enabled, selectedIds, onChangeNodes, onChange],
  );
  const [{ over }, drop] = useDrop<
    CanvasDragItem,
    { nodeId: string },
    { over: boolean }
  >(
    () => ({
      accept: canvasElementType,
      canDrop: (item, monitor) => {
        if (!enabled || node.type !== 'rectangle' || item.scope !== scope) {
          return false;
        }

        let parent: PageNode | undefined = node;

        while (parent) {
          if (item.nodes.some((selected) => selected.node.id === parent!.id)) {
            return false;
          }

          parent = model.nodes.find(
            (candidate) => candidate.id === parent!.parentId,
          );
        }

        // Combined shapes hold only shapes.
        if (
          node.operation &&
          item.nodes.some((selected) => !isShape(selected.node, model.nodes))
        ) {
          return false;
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
          positionAt(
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

        if (onChangeNodes) {
          const converted = freePlacementNodes(
            model,
            node.id,
            measureLayers(
              target.current.closest<HTMLElement>('[data-page-surface]')!,
            ),
          ).filter(
            (child) => !nodes.some((selected) => selected.id === child.id),
          );
          onChangeNodes([...converted, ...nodes]);
        } else if (nodes[0]) {
          onChange?.(nodes[0]);
        }

        if (nodes.length > 1 && onSelection) {
          onSelection(nodes.map((node) => node.id));
        } else {
          onSelect(item.node.id);
        }

        return { nodeId: item.node.id };
      },
      collect: (monitor) => ({
        over: monitor.isOver({ shallow: true }) && monitor.canDrop(),
      }),
    }),
    [
      node,
      model,
      scope,
      enabled,
      onChange,
      onSelect,
      onChangeNodes,
      onSelection,
    ],
  );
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

  return { sourceRef, targetRef, dragging, over };
}
