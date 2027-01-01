import {
  type ComponentProp,
  type CopyNode,
  type ElementData,
  elementProps,
  filledDesign,
  isPropLink,
  isValueSource,
  type PageDocument,
  type PageNode,
  type PropBindings,
  type PropValue,
  type SourceInput,
  textProps,
  type ValueSource,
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

/** What gives a value, without the props that are gone. */
function withoutGoneProps<From extends ElementData | SourceInput>(
  from: From,
  isGone: (id: string) => boolean,
): From | undefined {
  if (isValueSource(from)) {
    return sourceWithoutProps(from, isGone);
  }

  return 'prop' in from && isGone(from.prop) ? undefined : from;
}

function sourceWithoutProps<Source extends ValueSource>(
  source: Source,
  isGone: (id: string) => boolean,
): Source {
  return {
    ...source,
    inputs: Object.fromEntries(
      Object.entries(source.inputs).flatMap(([name, input]) => {
        const next = withoutGoneProps(input, isGone);

        return next ? [[name, next]] : [];
      }),
    ),
  };
}

/** An element whose plugins no longer look at props that are gone. */
function withoutSourceProps(
  node: PageNode,
  isGone: (id: string) => boolean,
): PageNode {
  if (!elementProps(node).some(({ prop }) => isGone(prop))) {
    return node;
  }

  const kept = <Value>(value: Value) =>
    isValueSource(value) ? sourceWithoutProps(value, isGone) : value;
  const next = { ...node, visible: kept(node.visible) };

  if (next.type === 'image') {
    return {
      ...next,
      links: { ...next.links, image: kept(next.links?.image) },
    };
  }

  if (next.type === 'text' || next.type === 'rectangle') {
    return {
      ...next,
      links: { ...next.links, text: next.links?.text?.map(kept) },
    } as PageNode;
  }

  if (next.type !== 'plugin') {
    return next;
  }

  const { data = {}, ...rest } = next;
  const links = Object.entries(data).flatMap(([name, from]) => {
    const link = withoutGoneProps(from, isGone);

    return link ? [[name, link] as const] : [];
  });

  return {
    ...rest,
    ...(links.length > 0 && { data: Object.fromEntries(links) }),
  };
}

/**
 * A design that no longer shows some props. A text keeps the words beside
 * them. An image goes with its prop, unless it has an image of its own.
 */
export function withoutProps(
  design: PageDocument,
  isGone: (id: string) => boolean,
): PageDocument {
  const nodes = design.nodes.flatMap((stored): PageNode[] => {
    const node = withoutSourceProps(
      textProps(stored)
        .filter((part) => isGone(part.prop))
        .reduce((next, part) => withoutProp(next, part.prop), stored),
      isGone,
    );

    if (!node.bind) {
      return [node];
    }

    const { bind, ...rest } = node;
    const kept = Object.fromEntries(
      Object.entries(bind).filter(([, id]) => id && !isGone(id)),
    );

    if (
      rest.type === 'image' &&
      bind.link &&
      !kept.link &&
      !rest.assetId &&
      !rest.links?.image
    ) {
      return [];
    }

    return [
      (Object.keys(kept).length > 0
        ? { ...rest, bind: kept }
        : rest) as PageNode,
    ];
  });

  return { ...design, nodes };
}

/**
 * Keep explicitly created props and their defaults, including props not yet
 * assigned to an element. Only uses of deleted props are removed.
 */
export function syncProps(
  design: PageDocument,
  props: readonly ComponentProp[],
): { design: PageDocument; props: ComponentProp[] } {
  const kept = new Set(props.map((prop) => prop.id));

  return {
    design: withoutProps(design, (id) => !kept.has(id)),
    props: [...props],
  };
}

/**
 * An element of a main design with a value for each prop: its sample, what
 * the example has, or its default.
 */
export function exampleNode(
  node: PageNode,
  {
    document,
    props,
    example,
  }: {
    document: PageDocument;
    props: ComponentProp[];
    example: CopyNode | undefined;
  },
) {
  const values = new Map(
    props.map(({ id, sample, default: usual }) => [
      id,
      sample ?? example?.props?.[id] ?? usual,
    ]),
  );
  const fill = example?.fill && {
    ...example.fill,
    props: Object.fromEntries(
      Object.entries(example.fill.props).filter(([id]) =>
        props.some((prop) => prop.id === id && prop.sample === undefined),
      ),
    ),
  };

  return filledDesign(
    { design: { ...document, nodes: [node] }, props },
    values,
    fill,
  ).nodes[0]!;
}
