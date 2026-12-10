import type { PageDocument, PageNode } from '@texivora/kernel';
import { type ReactNode, useRef } from 'react';
import { useDrop } from 'react-dnd';
import {
  freePlacementNodes,
  measureLayers,
  positionAt,
} from '../../../-utils/layers';
import { type CanvasDragItem, canvasElementType } from './drag';
import { roundCoordinate, snapMovement } from './geometry';

export function CanvasBoundary({
  scope,
  onChangeNodes,
  children,
  document,
}: {
  scope: string;
  onChangeNodes: (nodes: PageNode[]) => void;
  children: ReactNode;
  document: PageDocument;
}) {
  const boundary = useRef<HTMLDivElement | null>(null);
  const [, drop] = useDrop<CanvasDragItem>(
    () => ({
      accept: canvasElementType,
      canDrop: (item) => !item.cancelled && item.scope.startsWith(`${scope}:`),
      drop: (item, monitor) => {
        const offset = monitor.getDifferenceFromInitialOffset();

        if (item.cancelled || monitor.didDrop() || !offset) {
          return;
        }

        const root = item.page;

        if (!root?.dataset.elementId || !boundary.current?.contains(root)) {
          return;
        }

        const bounds = root.getBoundingClientRect();
        const scale = bounds.width / root.offsetWidth || 1;
        const delta = snapMovement(
          item.pageBounds,
          item.nodes,
          item.targets,
          offset,
        );
        onChangeNodes([
          ...freePlacementNodes(
            document,
            root.dataset.elementId,
            measureLayers(root.closest<HTMLElement>('[data-page-surface]')!),
          ).filter(
            (node) =>
              !item.nodes.some((selected) => selected.node.id === node.id),
          ),
          ...item.nodes.map((selected) =>
            positionAt(
              { ...selected.node, parentId: root.dataset.elementId! },
              {
                x: roundCoordinate(
                  Math.max(0, (selected.left + delta.x - bounds.left) / scale),
                ),
                y: roundCoordinate(
                  Math.max(0, (selected.top + delta.y - bounds.top) / scale),
                ),
                width: selected.width / scale,
                height: selected.height / scale,
              },
              { width: root.offsetWidth, height: root.offsetHeight },
            ),
          ),
        ]);

        return { bounded: true };
      },
    }),
    [scope, onChangeNodes, document],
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
