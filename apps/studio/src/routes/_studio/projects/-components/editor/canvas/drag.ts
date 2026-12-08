import type { PageDocument, PageNode } from '@texivora/kernel';
import { useCallback, useRef } from 'react';
import { useDrag, useDrop } from 'react-dnd';
import { getEmptyImage } from 'react-dnd-html5-backend';
import { selectionRoots } from '../../../-utils/selection';
import { constrainMovement, roundCoordinate } from './geometry';

export const canvasElementType = 'texivora-canvas-element';
export type CanvasDragItem = {
  cancelled?: boolean;
  node: PageNode;
  scope: string;
  scale: number;
  width: number;
  height: number;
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

        return {
          node,
          pageBounds: {
            left: pageBounds.left,
            top: pageBounds.top,
            right: pageBounds.right,
            bottom: pageBounds.bottom,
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
      canDrop: (item) => {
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
        const delta = constrainMovement(
          {
            left: Math.max(bounds.left, item.pageBounds.left),
            top: Math.max(bounds.top, item.pageBounds.top),
            right: Math.min(bounds.right, item.pageBounds.right),
            bottom: Math.min(bounds.bottom, item.pageBounds.bottom),
          },
          item.nodes,
          { x: pointer.x - initial.x, y: pointer.y - initial.y },
        );
        const nodes = item.nodes.map((selected) => ({
          ...selected.node,
          parentId: node.id,
          x: roundCoordinate(
            Math.min(
              100000,
              Math.max(0, (selected.left + delta.x - bounds.left) / scale),
            ),
          ),
          y: roundCoordinate(
            Math.min(
              100000,
              Math.max(0, (selected.top + delta.y - bounds.top) / scale),
            ),
          ),
        }));

        if (onChangeNodes) {
          onChangeNodes(nodes);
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
      drag(element);

      if (element) {
        preview(getEmptyImage(), { captureDraggingState: true });
      }
    },
    [drag, preview],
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
