import type { PageNode } from '@texivora/kernel';
import type { ReactNode } from 'react';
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
  const [, drop] = useDrop<CanvasDragItem>(
    () => ({
      accept: canvasElementType,
      canDrop: (item) => !item.cancelled && item.scope === scope,
      drop: (item, monitor) => {
        const offset = monitor.getDifferenceFromInitialOffset();

        if (item.cancelled || monitor.didDrop() || !offset) {
          return;
        }

        const delta = constrainMovement(item.pageBounds, item.nodes, offset);
        onChangeNodes(
          item.nodes.map((selected) => ({
            ...selected.node,
            x: roundCoordinate(
              Math.max(0, selected.node.x + delta.x / item.scale),
            ),
            y: roundCoordinate(
              Math.max(0, selected.node.y + delta.y / item.scale),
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
        drop(element);
      }}
      className='relative min-h-0 min-w-0 overflow-hidden'
    >
      {children}
    </div>
  );
}
