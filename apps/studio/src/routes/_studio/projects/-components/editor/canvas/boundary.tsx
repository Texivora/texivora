import type { PageDocument } from '@texivora/kernel';
import { type ReactNode, useRef } from 'react';
import { useDrop } from 'react-dnd';
import { insertIntoStack, placeInFree } from '../../../-utils/layers';
import {
  type CanvasDragItem,
  canvasElementType,
  insertsIntoStack,
  stackInsertion,
} from './drag';
import { roundCoordinate, snapMovement } from './geometry';

export function CanvasBoundary({
  scope,
  onChangeDocument,
  children,
  document,
}: {
  scope: string;
  onChangeDocument: (document: PageDocument) => void;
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

        const page = document.nodes.find((node) => node.parentId === null)!;
        const pointer = monitor.getClientOffset();
        const container = root.querySelector<HTMLElement>(
          `[data-node-children="${CSS.escape(page.id)}"]`,
        );

        // Outside every element, a stack page takes the drop at the nearest
        // place in its flow.
        if (
          page.type === 'rectangle' &&
          insertsIntoStack(page, item) &&
          pointer &&
          container
        ) {
          const { index } = stackInsertion(
            container,
            document,
            page,
            item,
            pointer,
          );
          onChangeDocument(
            insertIntoStack(
              document,
              item.nodes.map((selected) => selected.node.id),
              page.id,
              index,
            ),
          );

          return { bounded: true };
        }

        // Free children are placed in the page's content column, which is
        // narrower than the page when it sets a content width.
        const column = container ?? root;
        const bounds = column.getBoundingClientRect();
        const scale = bounds.width / column.offsetWidth || 1;
        const delta = snapMovement(
          item.pageBounds,
          item.nodes,
          item.targets,
          offset,
        );
        const moved = item.nodes.map((selected) =>
          placeInFree(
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
            { width: column.offsetWidth, height: column.offsetHeight },
          ),
        );
        onChangeDocument({
          ...document,
          nodes: document.nodes.map(
            (node) => moved.find((item) => item.id === node.id) ?? node,
          ),
        });

        return { bounded: true };
      },
    }),
    [scope, onChangeDocument, document],
  );

  return (
    <div
      ref={(element) => {
        boundary.current = element;
        drop(element);
      }}
      className='relative min-h-0 min-w-0 flex-1 overflow-hidden'
    >
      {children}
    </div>
  );
}
