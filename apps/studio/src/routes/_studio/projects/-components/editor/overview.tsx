import { getRouteApi } from '@tanstack/react-router';
import { pageRoleOf } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import { cn } from '@texivora/ui/lib/utils';
import { GripHorizontal } from 'lucide-react';
import {
  type PointerEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from 'react';
import { useStudioTabs } from '../../../-components/tabs/state';
import { updateProjectSession } from '../../../-utils/studio-session';
import type { CanvasTool } from '../../-utils/layers';
import { clickedElement } from '../../-utils/selection';
import { CompanionBoard } from './companion';
import { PageMenu } from './page-menu';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

export function OverviewCanvas({
  partId,
  pageId,
  pages,
  onFocus,
  children,
  tool,
}: {
  partId: string;
  pageId: string;
  pages: {
    id: string;
    name: string;
    revision: number;
    slug: string | null;
  }[];
  tool: CanvasTool;
  onFocus: (id: string, node?: string) => void;
  children: ReactNode;
}) {
  const { projectId } = projectRoute.useParams();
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

        return [page.id, position];
      }),
    );
  });

  // Remember newly placed boards after render, in one session write.
  useEffect(() => {
    const placed = Object.entries(positions).filter(
      ([id]) => !tabs.getBoardPosition(`${projectId}/${id}`),
    );

    if (!placed.length) {
      return;
    }

    updateProjectSession(projectId, (project) => {
      const next = { ...project.pages };

      for (const [id, board] of placed) {
        next[id] = { ...next[id], board };
      }

      return { ...project, pages: next };
    });
  }, [positions, projectId, tabs]);
  const currentPositions = { ...positions };

  for (const [index, page] of pages.entries()) {
    if (!currentPositions[page.id]) {
      let slot = index;
      let position = { x: (slot % 3) * 1400, y: Math.floor(slot / 3) * 1100 };

      while (
        Object.values(currentPositions).some(
          (item) => item.x === position.x && item.y === position.y,
        )
      ) {
        slot++;
        position = { x: (slot % 3) * 1400, y: Math.floor(slot / 3) * 1100 };
      }

      currentPositions[page.id] = position;
      tabs.setBoardPosition(`${projectId}/${page.id}`, position);
      setPositions(currentPositions);
    }
  }

  const move = (id: string, position: { x: number; y: number }) => {
    tabs.setBoardPosition(`${projectId}/${id}`, position);
    setPositions((previous) => ({ ...previous, [id]: position }));
  };

  const width = Math.max(
    1400,
    ...Object.values(currentPositions).map((position) => position.x + 1400),
  );
  const height = Math.max(
    1000,
    ...Object.values(currentPositions).map((position) => position.y + 1100),
  );

  const count = pages.filter((page) => !pageRoleOf(page.slug)).length;

  return (
    <PageMenu partId={partId} count={count} onDeleted={() => undefined}>
      <div
        role='group'
        aria-label='Overview boards'
        className='relative'
        style={{ width, height }}
      >
        {pages.map((page, index) => (
          <PageMenu
            key={page.id}
            partId={partId}
            page={page}
            count={count}
            onDeleted={(id, remaining) => {
              if (id === pageId) {
                onFocus(remaining);
              }
            }}
          >
            <OverviewBoard
              name={page.name}
              active={page.id === pageId}
              position={currentPositions[page.id] ?? { x: index * 1400, y: 0 }}
              tool={tool}
              onFocus={() => onFocus(page.id)}
              onMove={(position) => {
                move(page.id, position);
                onFocus(page.id);
              }}
            >
              {page.id === pageId ? (
                children
              ) : (
                <div
                  onClick={(event) =>
                    onFocus(page.id, clickedElement(event.target))
                  }
                >
                  <CompanionBoard
                    partId={partId}
                    pageId={page.id}
                    name={page.name}
                    showTitle={false}
                    onFocus={(node) => onFocus(page.id, node)}
                    tool={tool}
                    editable={tool !== 'select'}
                    contextMenu={false}
                  />
                </div>
              )}
            </OverviewBoard>
          </PageMenu>
        ))}
      </div>
    </PageMenu>
  );
}

function OverviewBoard({
  name,
  active,
  position,
  onFocus,
  onMove,
  children,
  tool,
}: {
  name: string;
  active: boolean;
  position: { x: number; y: number };
  onFocus: () => void;
  onMove: (position: { x: number; y: number }) => void;
  children: ReactNode;
  tool: CanvasTool;
}) {
  const armed = useRef(false);
  const suppressClick = useRef(false);
  const [offset, setOffset] = useState<{ x: number; y: number } | null>(null);

  const begin = (event: PointerEvent<HTMLElement>) => {
    if (!movable(event, tool)) {
      return;
    }

    const pointer = event.pointerId;
    const origin = { x: event.clientX, y: event.clientY };
    const scale =
      event.currentTarget.getBoundingClientRect().width /
        event.currentTarget.offsetWidth || 1;
    let moved = false;
    const change = (next: globalThis.PointerEvent) => ({
      x: (next.clientX - origin.x) / scale,
      y: (next.clientY - origin.y) / scale,
    });

    const stop = () => {
      armed.current = false;
      setOffset(null);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', stop);
    };

    function onPointerMove(next: globalThis.PointerEvent) {
      if (next.pointerId !== pointer) {
        return;
      }

      if (
        !moved &&
        Math.hypot(next.clientX - origin.x, next.clientY - origin.y) < 4
      ) {
        return;
      }

      moved = true;
      setOffset(change(next));
    }

    function onPointerUp(next: globalThis.PointerEvent) {
      if (next.pointerId !== pointer) {
        return;
      }

      stop();

      if (moved) {
        const delta = change(next);
        suppressClick.current = true;
        onMove({
          x: Math.max(0, Math.round(position.x + delta.x)),
          y: Math.max(0, Math.round(position.y + delta.y)),
        });
      }
    }

    armed.current = true;
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', stop);
  };

  return (
    <section
      aria-label={`Overview page ${name}`}
      data-board-position={`${position.x},${position.y}`}
      className={cn('absolute w-max', offset && 'z-10 opacity-80')}
      style={{
        left: position.x,
        top: position.y,
        transform: offset
          ? `translate(${offset.x}px, ${offset.y}px)`
          : undefined,
      }}
      onPointerDownCapture={begin}
      onDragStartCapture={(event) => {
        // Page roots are drag sources for elements; a board move must not
        // start a native drag that would swallow the pointer stream.
        if (armed.current) {
          event.preventDefault();
          event.stopPropagation();
        }
      }}
      onClickCapture={(event) => {
        if (suppressClick.current) {
          suppressClick.current = false;
          event.preventDefault();
          event.stopPropagation();
        }
      }}
    >
      <div className='mb-2 flex h-9 items-center gap-2'>
        <Button
          type='button'
          variant='ghost'
          size='icon-sm'
          aria-label={`Move page ${name}`}
          data-board-grip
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

/**
 * Whether a primary-button press should move the whole page board: it must
 * start on the grip or the page background (not an element), with the select
 * tool and no selection modifiers, which Shift-drag marquee and Ctrl-click use.
 */
function movable(
  event: {
    button: number;
    shiftKey: boolean;
    ctrlKey: boolean;
    metaKey: boolean;
    target: EventTarget;
  },
  tool: CanvasTool,
) {
  if (
    event.button !== 0 ||
    tool !== 'select' ||
    event.shiftKey ||
    event.ctrlKey ||
    event.metaKey ||
    !(event.target instanceof Element)
  ) {
    return false;
  }

  if (event.target.closest('[data-board-grip]')) {
    return true;
  }

  if (event.target.closest('[data-resize]')) {
    return false;
  }

  const element = event.target.closest<HTMLElement>('[data-element-id]');

  return element?.dataset.elementId === 'root';
}
