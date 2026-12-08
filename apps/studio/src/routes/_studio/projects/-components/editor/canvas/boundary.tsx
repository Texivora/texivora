import type { PageNode } from '@texivora/kernel';
import { type ReactNode, useRef } from 'react';
import { useDrop } from 'react-dnd';
import { type CanvasDragItem, canvasElementType } from './drag';
import { constrainMovement, roundCoordinate } from './geometry';

export function CanvasBoundary({
  scope,
  onChangeNodes,
  children,
}: {
  scope: string;
  onChangeNodes: (nodes: PageNode[]) => void;
  children: ReactNode;
}) {
  const boundary = useRef<HTMLDivElement | null>(null);
  const [, drop] = useDrop<CanvasDragItem>(
    () => ({
      accept: canvasElementType,
      canDrop: (item) => !item.cancelled && item.scope === scope,
      drop: (item, monitor) => {
        const offset = monitor.getDifferenceFromInitialOffset();

        if (item.cancelled || monitor.didDrop() || !offset) {
          return;
        }

        const root = boundary.current?.querySelector<HTMLElement>(
          '[aria-label="Page canvas"] [aria-label="Page bounds"]',
        );

        if (!root?.dataset.elementId) {
          return;
        }

        const bounds = root.getBoundingClientRect();
        const scale = bounds.width / root.offsetWidth || 1;
        const delta = constrainMovement(bounds, item.nodes, offset);
        onChangeNodes(
          item.nodes.map((selected) => ({
            ...selected.node,
            parentId: root.dataset.elementId!,
            x: roundCoordinate(
              Math.max(0, (selected.left + delta.x - bounds.left) / scale),
            ),
            y: roundCoordinate(
              Math.max(0, (selected.top + delta.y - bounds.top) / scale),
            ),
          })),
        );

        return { bounded: true };
      },
    }),
    [scope, onChangeNodes],
  );

  return (
    <div
      ref={(element) => {
        boundary.current = element;
        drop(element);
      }}
      className='relative min-h-0 min-w-0 overflow-hidden'
    >
      {children}
    </div>
  );
}
