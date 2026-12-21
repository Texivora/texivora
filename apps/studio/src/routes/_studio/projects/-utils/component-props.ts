import type {
  ComponentProp,
  PageDocument,
  PageNode,
  PropBindings,
} from '@texivora/kernel';

/** What an element can take from a prop. */
export type BindingSlot = keyof PropBindings;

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

/** The default placement for the selected element. */
export function defaultBindingSlot(node: PageNode): BindingSlot | undefined {
  return bindingSlots(node)[0];
}

/** What an existing prop is used for in its component's design. */
export function propBindingSlots(design: PageDocument, prop: ComponentProp) {
  const slots = ['text', 'link', 'visible'] as const;

  return slots.filter((slot) =>
    prop.kind
      ? slotKinds[slot] === prop.kind
      : design.nodes.some((node) => node.bind?.[slot] === prop.id),
  );
}

/**
 * Keep explicitly created props and their defaults, including props not yet
 * assigned to an element. Only bindings to deleted props are removed.
 */
export function syncProps(
  design: PageDocument,
  props: readonly ComponentProp[],
): { design: PageDocument; props: ComponentProp[] } {
  const byId = new Map(props.map((prop) => [prop.id, prop]));
  const nodes = design.nodes.map((node) => {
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
