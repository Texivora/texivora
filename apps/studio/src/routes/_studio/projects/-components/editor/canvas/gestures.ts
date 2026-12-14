import type { PageDocument, PageNode, PageSize } from '@texivora/kernel';
import { type MouseEvent, type PointerEvent, useRef, useState } from 'react';
import { isFree, positionAt } from '../../../-utils/layers';
import { shapeOwner } from '../../../-utils/shapes';
import { flowingBoxes } from './drag';
import { drawBox, insertionIndex, resizeBox } from './geometry';

type Box = ReturnType<typeof drawBox>;

/**
 * A size scaled by a resize, kept in its own mode where it has a number. An
 * axis the handle didn't move keeps its mode, so fill and hug survive
 * resizing the other way.
 */
function resized(size: PageSize, from: number, to: number): PageSize {
  if (from === to) {
    return size;
  }

  return size.mode === 'fixed'
    ? { ...size, value: (size.value * to) / from }
    : size.mode === 'relative'
      ? { ...size, percent: (size.percent * to) / from }
      : { mode: 'fixed', value: to };
}

export type CanvasDraft = {
  id: string;
  parentId: string;
  box: Box;
  creating: boolean;
};
type Gesture = {
  pointer: number;
  start: { x: number; y: number };
  scale: number;
  box: Box;
  node: PageNode;
  handle: string;
  creating: boolean;
  origin: { x: number; y: number };
  /** The parent's size in logical pixels, which anchored offsets follow. */
  parentSize: { width: number; height: number };
  /** Where a new element goes among a stack's flowing children. */
  index?: number | undefined;
};

export function useCanvasGestures({
  model,
  preview,
  tool,
  onCreate,
  onChange,
  onSelect,
}: {
  model: PageDocument;
  preview: boolean;
  tool: 'select' | PageNode['type'];
  onCreate?:
    | ((
        parentId: string,
        type: PageNode['type'],
        box: Box,
        index?: number,
      ) => void)
    | undefined;
  onChange?: ((node: PageNode) => void) | undefined;
  onSelect: (id: string) => void;
}) {
  const consumed = useRef(false);
  const gesture = useRef<Gesture | null>(null);
  const [draft, setDraft] = useState<CanvasDraft | null>(null);

  function cancel() {
    gesture.current = null;
    setDraft(null);
  }

  function begin(event: PointerEvent<HTMLDivElement>) {
    consumed.current = false;

    if (
      preview ||
      event.button !== 0 ||
      !(event.target instanceof HTMLElement)
    ) {
      return;
    }

    const target = event.target.closest<HTMLElement>('[data-element-id]');
    const node = model.nodes.find(
      (item) => item.id === target?.dataset.elementId,
    );
    const creating = tool !== 'select';
    const handle =
      event.target.closest<HTMLElement>('[data-resize]')?.dataset.resize ?? '';

    if (!node || (!creating && !handle)) {
      return;
    }

    let parentNode = creating
      ? node.type === 'rectangle'
        ? node
        : model.nodes.find((item) => item.id === node.parentId)!
      : model.nodes.find((item) => item.id === node.parentId)!;

    // New elements land beside a combined shape, not inside it or its parts.
    const owner = creating ? shapeOwner(model, parentNode.id) : undefined;

    if (owner) {
      parentNode = model.nodes.find((item) => item.id === owner)!;
    }

    while (
      creating &&
      parentNode.type === 'rectangle' &&
      parentNode.operation &&
      parentNode.parentId !== null
    ) {
      parentNode = model.nodes.find((item) => item.id === parentNode.parentId)!;
    }

    const parent = event.currentTarget.querySelector<HTMLElement>(
      `[data-node-children="${parentNode.id}"]`,
    );

    if (!parent || (!creating && node.parentId === null)) {
      return;
    }

    consumed.current = true;
    event.preventDefault();
    event.currentTarget.focus({ preventScroll: true });
    event.currentTarget.setPointerCapture(event.pointerId);
    const parentBounds = parent.getBoundingClientRect();
    const scale = parentBounds.width / parent.offsetWidth || 1;
    const bounds = target!.getBoundingClientRect();
    const point = {
      x: Math.max(0, (event.clientX - parentBounds.left) / scale),
      y: Math.max(0, (event.clientY - parentBounds.top) / scale),
    };
    const box = creating
      ? { ...point, width: 4, height: 4 }
      : {
          x: (bounds.left - parentBounds.left) / scale,
          y: (bounds.top - parentBounds.top) / scale,
          width: bounds.width / scale,
          height: bounds.height / scale,
        };
    gesture.current = {
      pointer: event.pointerId,
      start: point,
      scale,
      box,
      node: creating ? parentNode : node,
      handle,
      creating,
      origin: { x: event.clientX, y: event.clientY },
      parentSize: { width: parent.offsetWidth, height: parent.offsetHeight },
      index:
        creating && parentNode.type === 'rectangle' && !isFree(parentNode)
          ? insertionIndex(
              parentNode.layout.direction === 'horizontal'
                ? 'horizontal'
                : 'vertical',
              flowingBoxes(parent, model, parentNode.id, []),
              { x: event.clientX, y: event.clientY },
            )
          : undefined,
    };
    setDraft({
      id: creating ? 'drawing' : node.id,
      parentId: parentNode.id,
      box,
      creating,
    });
  }

  function moving(event: PointerEvent<HTMLDivElement>) {
    const current = gesture.current;

    if (!current || current.pointer !== event.pointerId) {
      return;
    }

    const dx = (event.clientX - current.origin.x) / current.scale;
    const dy = (event.clientY - current.origin.y) / current.scale;
    const box = current.creating
      ? drawBox(
          current.start,
          { x: current.start.x + dx, y: current.start.y + dy },
          tool === 'circle' || event.shiftKey,
        )
      : resizeBox(
          current.box,
          dx,
          dy,
          current.handle,
          current.node.type === 'circle' || event.shiftKey,
        );
    setDraft({
      id: current.creating ? 'drawing' : current.node.id,
      parentId: draft!.parentId,
      box,
      creating: current.creating,
    });
  }

  function finish(event: PointerEvent<HTMLDivElement>) {
    const current = gesture.current;

    if (!current || current.pointer !== event.pointerId || !draft) {
      return;
    }

    cancel();
    const moved =
      Math.hypot(
        event.clientX - current.origin.x,
        event.clientY - current.origin.y,
      ) > 3;

    if (current.creating && tool !== 'select') {
      onCreate?.(
        current.node.id,
        tool,
        moved
          ? draft.box
          : {
              ...draft.box,
              width: tool === 'text' ? 240 : 160,
              height: tool === 'text' ? 64 : 160,
            },
        current.index,
      );
    } else if (moved) {
      // The element as it is now: starting the gesture can commit an inline
      // text edit, which this resize must keep.
      const node =
        model.nodes.find((item) => item.id === current.node.id) ?? current.node;
      const parent = model.nodes.find((item) => item.id === node.parentId);
      const placed =
        node.position || isFree(parent)
          ? positionAt(node, draft.box, current.parentSize)
          : node;

      onChange?.({
        ...placed,
        width: resized(node.width, current.box.width, draft.box.width),
        height: resized(node.height, current.box.height, draft.box.height),
      });
      onSelect(node.id);
    }
  }

  function consumeClick(event: MouseEvent<HTMLDivElement>) {
    if (consumed.current) {
      event.stopPropagation();
      consumed.current = false;
    }
  }

  return { draft, begin, moving, finish, cancel, consumeClick };
}
