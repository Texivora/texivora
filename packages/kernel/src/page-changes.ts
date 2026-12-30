import type { Component, ComponentProp } from './components';
import type { PageDocument, PageNode } from './pages';

export type ChangedElement = {
  id: string;
  name: string;
  /** Its text before, if that changed. The name is the text it has now. */
  before?: string;
};
export type PageChanges = {
  added: ChangedElement[];
  changed: ChangedElement[];
  removed: ChangedElement[];
};

/** How much of an element's text stands for it. */
const maximumTextLength = 60;

function textOf(node: PageNode) {
  const text = ('text' in node && node.text) || '';

  return text.length > maximumTextLength
    ? `${text.slice(0, maximumTextLength)}…`
    : text;
}

/** What people see an element called. */
function elementName(node: PageNode) {
  if (node.name || textOf(node)) {
    return node.name || textOf(node);
  }

  if (node.type === 'plugin') {
    return node.plugin.name;
  }

  return node.parentId === null
    ? 'Frame'
    : `${node.type[0]!.toUpperCase()}${node.type.slice(1)}`;
}

function named(nodes: readonly PageNode[]) {
  return nodes.map((node) => ({ id: node.id, name: elementName(node) }));
}

/** The elements of `nodes` that `others` lacks, without what is inside them. */
function missingFrom(
  nodes: readonly PageNode[],
  others: ReadonlyMap<string, PageNode>,
) {
  const missing = nodes.filter(({ id }) => !others.has(id));
  const ids = new Set(missing.map(({ id }) => id));

  return named(
    missing.filter(({ parentId }) => !parentId || !ids.has(parentId)),
  );
}

/** The IDs that are out of order, read from the first one on. */
function outOfOrder(
  ids: readonly string[],
  order: ReadonlyMap<string, number>,
) {
  let last = -1;

  return ids.filter((id) => {
    const place = order.get(id) ?? 0;
    const moved = place < last;
    last = Math.max(last, place);

    return moved;
  });
}

/** The elements that changed places with others of their parent. */
function movedElements(
  before: readonly PageNode[],
  after: readonly PageNode[],
  old: ReadonlyMap<string, PageNode>,
) {
  const order = new Map(before.map(({ id }, index) => [id, index]));
  const back = new Map(
    before.map(({ id }, index) => [id, before.length - index]),
  );
  const siblings = Map.groupBy(
    after.filter(({ id, parentId }) => old.get(id)?.parentId === parentId),
    ({ parentId }) => parentId,
  );

  return new Set(
    [...siblings.values()].flatMap((nodes) => {
      const ids = nodes.map(({ id }) => id);
      // One that moved up passes the others, which is not their change.
      const down = outOfOrder(ids, order);
      const up = outOfOrder(ids.toReversed(), back);

      return down.length < up.length ? down : up;
    }),
  );
}

/**
 * What differs between two versions of a page, by the IDs of its elements. An
 * element that comes or goes stands for everything inside it.
 */
export function pageChanges(
  before: PageDocument,
  after: PageDocument,
): PageChanges {
  const old = new Map(before.nodes.map((node) => [node.id, node]));
  const current = new Map(after.nodes.map((node) => [node.id, node]));
  const moved = movedElements(before.nodes, after.nodes, old);

  return {
    added: missingFrom(after.nodes, old),
    changed: after.nodes.flatMap((node) => {
      const { id } = node;
      const previous = old.get(id);

      if (
        !previous ||
        (JSON.stringify(previous) === JSON.stringify(node) && !moved.has(id))
      ) {
        return [];
      }

      const [text, before] = [textOf(node), textOf(previous)];

      return text && before && text !== before
        ? [{ id, name: text, before }]
        : [{ id, name: elementName(node) }];
    }),
    removed: missingFrom(before.nodes, current),
  };
}

function namedProp({ id, name }: ComponentProp) {
  // An element can have the same ID.
  return { id: `prop-${id}`, name: `${name} (prop)` };
}

/**
 * What differs between two versions of a component, in its design and in the
 * props that copies fill in.
 */
export function componentChanges(
  before: Pick<Component, 'design' | 'props'>,
  after: Pick<Component, 'design' | 'props'>,
): PageChanges {
  const { added, changed, removed } = pageChanges(before.design, after.design);

  function previous(prop: ComponentProp) {
    return before.props.find(({ id }) => id === prop.id);
  }

  return {
    added: [
      ...added,
      ...after.props.filter((prop) => !previous(prop)).map(namedProp),
    ],
    changed: [
      ...changed,
      ...after.props
        .filter((prop) => {
          const old = previous(prop);

          return old && JSON.stringify(old) !== JSON.stringify(prop);
        })
        .map(namedProp),
    ],
    removed: [
      ...removed,
      ...before.props
        .filter(({ id }) => !after.props.some((prop) => prop.id === id))
        .map(namedProp),
    ],
  };
}
