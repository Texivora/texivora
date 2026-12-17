import type {
  ComponentProp,
  LinkValue,
  PageDocument,
  PageNode,
  PropBindings,
} from '@texivora/kernel';
import { componentName, freeName } from '@texivora/kernel';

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

/** The link an element shows now: its image, or where its action goes. */
function ownLink(node: PageNode): LinkValue | null {
  if (node.type === 'image') {
    return { type: 'asset', assetId: node.assetId };
  }

  return node.action?.type === 'openUrl'
    ? { type: 'url', url: node.action.url }
    : null;
}

/** What a new prop for an element is called. */
const slotNames: Record<BindingSlot, (node: PageNode) => string> = {
  text: (node) => node.name ?? 'Text',
  link: (node) => node.name ?? (node.type === 'image' ? 'Image' : 'Link'),
  visible: (node) => `Show ${node.name ?? node.type}`,
};

/** A new prop for an element's text, link or visibility, named freely. */
export function newProp(
  props: readonly ComponentProp[],
  node: PageNode,
  slot: BindingSlot,
): ComponentProp {
  const wanted = slotNames[slot](node);
  const name = freeName(
    props.map((prop) => prop.name),
    componentName.safeParse(wanted).success ? wanted : 'Prop',
  );
  const id = crypto.randomUUID();

  if (slot === 'text') {
    return { id, name, kind: 'text', default: 'text' in node ? node.text : '' };
  }

  if (slot === 'link') {
    return { id, name, kind: 'link', default: ownLink(node) };
  }

  return { id, name, kind: 'visibility', default: true };
}

/**
 * A component's props as its main design shows them: each prop's default is
 * the value of the first element bound to it, and props no element uses are
 * dropped. Bindings to props that are gone are dropped too.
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
  const synced = props.flatMap((prop): ComponentProp[] => {
    const bound = nodes.find((node) =>
      Object.values(node.bind ?? {}).includes(prop.id),
    );

    if (!bound) {
      return [];
    }

    if (prop.kind === 'text') {
      return [{ ...prop, default: 'text' in bound ? bound.text : '' }];
    }

    if (prop.kind === 'link') {
      return [{ ...prop, default: ownLink(bound) ?? prop.default }];
    }

    return [{ ...prop, default: !bound.hidden }];
  });

  return { design: { ...design, nodes }, props: synced };
}
