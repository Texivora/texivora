import {
  type ComponentProp,
  maximumPageNodes,
  type PageNode,
  placedGeometry,
} from '@texivora/kernel';
import { use } from 'react';
import {
  type BindingSlot,
  bindingSlots,
  slotKinds,
} from '../../../-utils/component-props';
import { ElementBarContext } from '../bar-context';
import { usePageSource } from '../states/source';
import type { DropPoint } from './prop-drag';
import { insertAt } from './text-drop';

/** The size a dropped prop's text starts at, unless its container is narrower. */
const placedText = { width: 160, height: 24 };

/** The binding a prop dropped on the element takes, if it shows one there. */
function droppedSlot(
  node: PageNode,
  prop: ComponentProp,
): BindingSlot | undefined {
  if (prop.kind && prop.kind !== 'text') {
    return bindingSlots(node).find((slot) => slotKinds[slot] === prop.kind);
  }

  if (node.type === 'text') {
    return 'text';
  }

  return node.type === 'image' && !prop.kind ? 'link' : undefined;
}

/** Whether a text can be placed in the element. */
function holdsText(node: PageNode) {
  return (
    node.type === 'rectangle' &&
    !node.operation &&
    (!node.isGroup || node.parentId === null)
  );
}

/**
 * Places props in the component on the canvas: between the words of the text
 * at a point, on the image there, or as a new text. `copyId` limits it to one copy, whose
 * elements stand for those of its main design.
 */
export function usePropPlacement(copyId: string | undefined) {
  const source = usePageSource();
  const bar = use(ElementBarContext);

  /** The canvas element dropped on, under any floating panel. */
  function elementAt({ x, y }: DropPoint) {
    const hit = document
      .elementsFromPoint(x, y)
      .find(
        (element) => !element.closest('[data-radix-popper-content-wrapper]'),
      );
    const canvas = hit?.closest<HTMLElement>('[data-page-surface]');

    if (!canvas || (bar && canvas.dataset.canvasInstance !== bar.instance)) {
      return null;
    }

    return hit!.closest<HTMLElement>(
      copyId
        ? `[data-element-id="${CSS.escape(copyId)}"]`
        : '[data-element-id]',
    );
  }

  function canPlace(point: DropPoint) {
    return elementAt(point) !== null;
  }

  /** Places a prop, returning the design's element that shows it now. */
  function place(prop: ComponentProp, point: DropPoint): string | undefined {
    const hit = elementAt(point);
    const latest = source?.latest();
    const root = latest?.document.nodes.find((node) => node.parentId === null);

    if (!hit || !latest || !root) {
      return undefined;
    }

    const { nodes } = latest.document;

    /** The design's own ID for an element drawn on the canvas. */
    function designId(element: HTMLElement) {
      const id = element.dataset.propTarget;

      if (!copyId || id === undefined) {
        return id;
      }

      return id === copyId ? root!.id : id.slice(copyId.length + 1);
    }

    const scope = copyId
      ? hit
      : hit.closest<HTMLElement>('[data-page-surface]')!;
    const drawn = [
      ...(copyId ? [hit] : []),
      ...scope.querySelectorAll<HTMLElement>('[data-prop-target]'),
    ];
    // The topmost element is drawn last. Without one, such as between two
    // repeated items, the prop goes in the nearest edge of the component.
    const under = drawn
      .filter((element) => {
        const box = element.getBoundingClientRect();

        return (
          box.width > 0 &&
          box.height > 0 &&
          point.x >= box.left &&
          point.x <= box.right &&
          point.y >= box.top &&
          point.y <= box.bottom
        );
      })
      .reverse();
    const first = drawn.findLast((element) => designId(element) === root.id);

    for (const element of first ? [...under, first] : under) {
      const target = nodes.find((node) => node.id === designId(element));
      const slot = target && droppedSlot(target, prop);

      if (target?.type === 'text' && slot === 'text') {
        const next = insertAt(target, { prop: prop.id }, element, point);

        if (!next) {
          return undefined;
        }

        latest.commit({
          ...latest.document,
          nodes: nodes.map((node) => (node.id === target.id ? next : node)),
        });

        return target.id;
      }

      if (target && slot && slot !== 'text') {
        latest.commit({
          ...latest.document,
          nodes: nodes.map((node) =>
            node.id === target.id
              ? { ...node, bind: { ...node.bind, [slot]: prop.id } }
              : node,
          ),
        });

        return target.id;
      }

      if (
        target &&
        holdsText(target) &&
        (!prop.kind || prop.kind === 'text') &&
        nodes.length < maximumPageNodes
      ) {
        const content =
          element.querySelector<HTMLElement>(':scope > [data-prop-content]') ??
          element;
        const box = content.getBoundingClientRect();
        const scale = box.width / content.offsetWidth || 1;
        const x = Math.max(0, (point.x - box.left) / scale);
        const y = Math.max(0, (point.y - box.top) / scale);

        const id = crypto.randomUUID();

        latest.commit({
          ...latest.document,
          nodes: [
            ...nodes,
            {
              id,
              parentId: target.id,
              type: 'text',
              name: prop.name,
              text: '',
              variant: 'paragraph',
              links: { text: [{ prop: prop.id }] },
              ...placedGeometry({
                x: x + content.scrollLeft,
                y:
                  Math.min(
                    y,
                    Math.max(0, content.clientHeight - placedText.height),
                  ) + content.scrollTop,
                width: Math.min(
                  placedText.width,
                  Math.max(1, content.clientWidth - x),
                ),
                height: placedText.height,
              }),
              height: { mode: 'hug' },
            },
          ],
        });

        return id;
      }
    }

    return undefined;
  }

  return { canPlace, place };
}
