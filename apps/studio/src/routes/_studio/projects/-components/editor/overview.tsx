import { Button } from '@texivora/ui/components/button';
import { cn } from '@texivora/ui/lib/utils';
import { GripHorizontal } from 'lucide-react';
import { type ReactNode, useRef, useState } from 'react';
import { useDrag, useDrop } from 'react-dnd';
import { useStudioTabs } from '../../../-components/tabs/state';
import { CompanionBoard } from './companion';

const boardType = 'texivora-overview-board';

export function OverviewCanvas({
  projectId,
  pageId,
  pages,
  onFocus,
  children,
}: {
  projectId: string;
  pageId: string;
  pages: { id: string; name: string }[];
  onFocus: (id: string, node?: string) => void;
  children: ReactNode;
}) {
  const tabs = useStudioTabs();
  const [positions, setPositions] = useState(() => {
    const occupied = pages.flatMap(
      (page) => tabs.getBoardPosition(`${projectId}/${page.id}`) ?? [],
    );

    return Object.fromEntries(
      pages.map((page, index) => {
        const key = `${projectId}/${page.id}`;
        let position = tabs.getBoardPosition(key);

        if (!position) {
          let slot = index;

          do {
            position = { x: (slot % 3) * 1400, y: Math.floor(slot / 3) * 1100 };
            slot++;
          } while (
            occupied.some(
              (item) =>
                position!.x < item.x + 1400 &&
                position!.x + 1400 > item.x &&
                position!.y < item.y + 1100 &&
                position!.y + 1100 > item.y,
            )
          );

          occupied.push(position);
        }

        tabs.setBoardPosition(key, position);

        return [page.id, position];
      }),
    );
  });
  const [, drop] = useDrop<{
    id: string;
    position: { x: number; y: number };
    scale: number;
  }>(
    () => ({
      accept: boardType,
      drop: (item, monitor) => {
        const delta = monitor.getDifferenceFromInitialOffset();

        if (delta) {
          const position = {
            x: Math.max(0, Math.round(item.position.x + delta.x / item.scale)),
            y: Math.max(0, Math.round(item.position.y + delta.y / item.scale)),
          };
          tabs.setBoardPosition(`${projectId}/${item.id}`, position);
          setPositions((previous) => ({ ...previous, [item.id]: position }));
        }

        return { board: true };
      },
    }),
    [projectId, tabs],
  );
  const width = Math.max(
    1400,
    ...Object.values(positions).map((position) => position.x + 1400),
  );
  const height = Math.max(
    1000,
    ...Object.values(positions).map((position) => position.y + 1100),
  );

  return (
    <div
      ref={(element) => {
        drop(element);
      }}
      role='group'
      aria-label='Overview boards'
      className='relative'
      style={{ width, height }}
    >
      {pages.map((page, index) => (
        <OverviewBoard
          key={page.id}
          id={page.id}
          name={page.name}
          active={page.id === pageId}
          position={positions[page.id] ?? { x: index * 1400, y: 0 }}
          onFocus={() => onFocus(page.id)}
        >
          {page.id === pageId ? (
            children
          ) : (
            <div
              onClick={(event) =>
                onFocus(
                  page.id,
                  event.target instanceof HTMLElement
                    ? event.target.closest<HTMLElement>('[data-element-id]')
                        ?.dataset.elementId
                    : undefined,
                )
              }
            >
              <CompanionBoard
                projectId={projectId}
                pageId={page.id}
                name={page.name}
                showTitle={false}
                onFocus={(node) => onFocus(page.id, node)}
              />
            </div>
          )}
        </OverviewBoard>
      ))}
    </div>
  );
}

function OverviewBoard({
  id,
  name,
  active,
  position,
  onFocus,
  children,
}: {
  id: string;
  name: string;
  active: boolean;
  position: { x: number; y: number };
  onFocus: () => void;
  children: ReactNode;
}) {
  const board = useRef<HTMLElement>(null);
  const [{ dragging }, drag] = useDrag(
    () => ({
      type: boardType,
      item: () => ({
        id,
        position,
        scale:
          board.current!.getBoundingClientRect().width /
            board.current!.offsetWidth || 1,
      }),
      collect: (monitor) => ({ dragging: monitor.isDragging() }),
    }),
    [id, position],
  );

  return (
    <section
      ref={board}
      aria-label={`Overview page ${name}`}
      data-board-position={`${position.x},${position.y}`}
      className={cn('absolute w-max', dragging && 'opacity-40')}
      style={{ left: position.x, top: position.y }}
    >
      <div className='mb-2 flex h-9 items-center gap-2'>
        <Button
          ref={(element) => {
            drag(element);
          }}
          type='button'
          variant='ghost'
          size='icon-sm'
          aria-label={`Move page ${name}`}
          className='cursor-grab active:cursor-grabbing'
        >
          <GripHorizontal />
        </Button>
        <Button
          type='button'
          variant='ghost'
          size='sm'
          aria-pressed={active}
          className='cursor-pointer'
          onClick={onFocus}
        >
          {active ? name : `Edit ${name}`}
        </Button>
        {active && (
          <span className='text-xs text-muted-foreground'>Editing</span>
        )}
      </div>
      {children}
    </section>
  );
}
