import {
  type Announcements,
  closestCenter,
  DndContext,
  KeyboardSensor,
  type Modifier,
  MouseSensor,
  TouchSensor,
  type UniqueIdentifier,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { Fragment, type ReactNode, useId } from 'react';
import { useArranged } from './kept';

type Entry = { id: string; value: { label: string } };

const onlyUpAndDown: Modifier = ({ transform }) => ({ ...transform, x: 0 });

function Draggable({
  id,
  isFixed,
  children,
}: {
  id: string;
  isFixed: boolean;
  children: ReactNode;
}) {
  const {
    setNodeRef,
    listeners,
    attributes,
    transform,
    transition,
    isDragging,
  } = useSortable({ id, disabled: isFixed });

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: the link inside is what someone uses.
    <div
      ref={setNodeRef}
      {...listeners}
      // What someone moves is a link that another plugin draws, so a screen
      // reader hears there how to do it.
      onFocus={({ target }) => {
        if (isFixed) {
          target.removeAttribute('aria-describedby');
        } else {
          target.setAttribute(
            'aria-describedby',
            attributes['aria-describedby'],
          );
        }
      }}
      // A browser drags the address of a link otherwise.
      onDragStart={(event) => event.preventDefault()}
      style={{
        transform: transform ? `translateY(${transform.y}px)` : undefined,
        transition,
        position: 'relative',
        zIndex: isDragging ? 1 : undefined,
        opacity: isDragging ? 0.7 : undefined,
        // Letting go of a link would follow it.
        pointerEvents: isDragging ? 'none' : undefined,
      }}
    >
      {children}
    </div>
  );
}

/**
 * The entries of a placeholder, which someone can put in another order: by
 * dragging one, or with the space bar and the arrow keys.
 */
export function Entries<Listed extends Entry>({
  placeholder,
  entries,
  isFixed,
  children,
}: {
  placeholder: string;
  entries: readonly Listed[];
  /** While some are left out, there is no telling where one would go. */
  isFixed: boolean;
  children: (entry: Listed) => ReactNode;
}) {
  const dndId = useId();
  const [arranged, arrange] = useArranged(placeholder, entries);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, {
      activationConstraint: { delay: 250, tolerance: 5 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
      // Enter follows the link.
      keyboardCodes: {
        start: ['Space'],
        cancel: ['Escape'],
        end: ['Space', 'Enter', 'Tab'],
      },
    }),
  );
  const ids = arranged.map(({ id }) => id);

  function nameOf(id: UniqueIdentifier) {
    return arranged.find((entry) => entry.id === id)?.value.label ?? '';
  }

  const announcements: Announcements = {
    onDragStart: ({ active }) => `Moving ${nameOf(active.id)}.`,
    onDragOver: ({ active, over }) =>
      over
        ? `${nameOf(active.id)} is at place ${ids.indexOf(String(over.id)) + 1} of ${ids.length}.`
        : undefined,
    onDragEnd: ({ active }) => `${nameOf(active.id)} is put down.`,
    onDragCancel: ({ active }) => `${nameOf(active.id)} is back at its place.`,
  };

  if (arranged.length < 2) {
    return arranged.map((entry) => (
      <Fragment key={entry.id}>{children(entry)}</Fragment>
    ));
  }

  return (
    <DndContext
      id={dndId}
      sensors={sensors}
      collisionDetection={closestCenter}
      modifiers={[onlyUpAndDown]}
      accessibility={{
        announcements,
        screenReaderInstructions: {
          draggable:
            'Press the space bar to move it. Then use the arrow keys, and the space bar to put it down or Escape to leave it where it was.',
        },
      }}
      onDragEnd={({ active, over }) => {
        if (over && over.id !== active.id) {
          arrange(
            arrayMove(
              ids,
              ids.indexOf(String(active.id)),
              ids.indexOf(String(over.id)),
            ),
          );
        }
      }}
    >
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        {arranged.map((entry) => (
          <Draggable key={entry.id} id={entry.id} isFixed={isFixed}>
            {children(entry)}
          </Draggable>
        ))}
      </SortableContext>
    </DndContext>
  );
}
