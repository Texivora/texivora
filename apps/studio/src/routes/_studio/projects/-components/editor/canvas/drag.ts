import type { PageDocument, PageNode } from '@texivora/kernel';
import { useCallback, useRef } from 'react';
import { useDrag, useDrop } from 'react-dnd';
import { getEmptyImage } from 'react-dnd-html5-backend';
import { roundCoordinate } from './geometry';

export const canvasElementType = 'texivora-canvas-element';
export type CanvasDragItem = {
  node: PageNode;
  scope: string;
  scale: number;
  width: number;
  height: number;
};

export function useElementDrag({
  node,
  model,
  scope,
  enabled,
  onChange,
  onSelect,
}: {
  node: PageNode;
  model: PageDocument;
  scope: string;
  enabled: boolean;
  onChange?: ((node: PageNode) => void) | undefined;
  onSelect: (id: string) => void;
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

        return {
          node,
          scope,
          scale: bounds.width / element.offsetWidth || 1,
          width: bounds.width,
          height: bounds.height,
        };
      },
      collect: (monitor) => ({ dragging: monitor.isDragging() }),
    }),
    [node, scope, enabled],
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
          if (parent.id === item.node.id) {
            return false;
          }

          parent = model.nodes.find(
            (candidate) => candidate.id === parent!.parentId,
          );
        }

        return true;
      },
      drop: (item, monitor) => {
        if (monitor.didDrop() || !target.current) {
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
        onChange?.({
          ...item.node,
          parentId: node.id,
          x: roundCoordinate(
            Math.min(
              100000,
              Math.max(
                0,
                (pointer.x - bounds.left) / scale -
                  (initial.x - origin.x) / item.scale,
              ),
            ),
          ),
          y: roundCoordinate(
            Math.min(
              100000,
              Math.max(
                0,
                (pointer.y - bounds.top) / scale -
                  (initial.y - origin.y) / item.scale,
              ),
            ),
          ),
        });
        onSelect(item.node.id);

        return { nodeId: item.node.id };
      },
      collect: (monitor) => ({
        over: monitor.isOver({ shallow: true }) && monitor.canDrop(),
      }),
    }),
    [node, model, scope, enabled, onChange, onSelect],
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
