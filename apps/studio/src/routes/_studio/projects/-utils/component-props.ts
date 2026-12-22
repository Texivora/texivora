import {
  type ComponentProp,
  type PageDocument,
  type PageNode,
  type PropBindings,
  type PropValue,
  textProps,
} from '@texivora/kernel';
import { withoutProp } from './text-template';

/** What an element can take from a prop. */
export type BindingSlot = 'text' | keyof PropBindings;

/** The kind of prop each binding takes. */
export const slotKinds = {
  text: 'text',
  link: 'link',
  visible: 'visibility',
} as const satisfies Record<BindingSlot, ComponentProp['kind']>;

/** The bindings an element can have: text, an image or link, and showing. */
export function bindingSlots(node: PageNode): BindingSlot[] {
  const slots: BindingSlot[] = [];

  if (node.type === 'text' || (node.type === 'rectangle' && !node.isGroup)) {
    slots.push('text');
  }

  if (node.type !== 'component') {
    slots.push('link');
  }

  if (node.parentId !== null) {
    slots.push('visible');
  }

  return slots;
}

/**
 * A prop with another sample. Emptied, it has none: the key is left out, as
 * it is once saved, so the component still matches what was stored.
 */
export function withSample(
  prop: ComponentProp,
  sample: PropValue | null,
): ComponentProp {
  const { sample: _, ...rest } = prop;

  return sample === null || sample === ''
    ? rest
    : ({ ...rest, sample } as ComponentProp);
}

/** The default placement for the selected element. */
export function defaultBindingSlot(node: PageNode): BindingSlot | undefined {
  return bindingSlots(node)[0];
}

/** Whether an element shows a prop in one of its placements. */
export function showsProp(node: PageNode, slot: BindingSlot, id: string) {
  return slot === 'text'
    ? textProps(node).some((part) => part.prop === id)
    : node.bind?.[slot] === id;
}

/** What an existing prop is used for in its component's design. */
export function propBindingSlots(design: PageDocument, prop: ComponentProp) {
  const slots = ['text', 'link', 'visible'] as const;

  return slots.filter((slot) =>
    prop.kind
      ? slotKinds[slot] === prop.kind
      : design.nodes.some((node) => showsProp(node, slot, prop.id)),
  );
}

/**
 * Keep explicitly created props and their defaults, including props not yet
 * assigned to an element. Only uses of deleted props are removed.
 */
export function syncProps(
  design: PageDocument,
  props: readonly ComponentProp[],
): { design: PageDocument; props: ComponentProp[] } {
  const byId = new Map(props.map((prop) => [prop.id, prop]));
  const nodes = design.nodes.map((stored) => {
    const node = textProps(stored)
      .filter((part) => !byId.has(part.prop))
      .reduce((next, part) => withoutProp(next, part.prop), stored);

    if (!node.bind) {
      return node;
    }

    const kept = Object.fromEntries(
      Object.entries(node.bind).filter(([, id]) => id && byId.has(id)),
    );
    const { bind: _, ...rest } = node;

    return (
      Object.keys(kept).length > 0 ? { ...rest, bind: kept } : rest
    ) as PageNode;
  });

  return { design: { ...design, nodes }, props: [...props] };
}
