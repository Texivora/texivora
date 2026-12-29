import { z } from 'zod';
import type { Component } from './components';
import { isWordLink } from './page-links';
import type { PageDocument, PageNode } from './pages';

/** What a lock can keep of an element. `rest` is all that no other one has. */
export const propertyGroup = z.enum([
  'text',
  'colors',
  'size',
  'position',
  'links',
  'rest',
]);
export type PropertyGroup = z.infer<typeof propertyGroup>;

/** What a lock keeps, on an element and on everything inside it. */
export const lockedGroups = z
  .array(propertyGroup)
  .min(1)
  .refine((groups) => new Set(groups).size === groups.length);

export type ElementLock = {
  elementId: string;
  groups: readonly PropertyGroup[];
};

/** The groups that fields belong to. Those that are not here are the rest. */
type FieldGroups = {
  [field: string]: readonly PropertyGroup[] | FieldGroups;
};

const colors = {
  fill: ['colors'],
  color: ['colors'],
  borderColor: ['colors'],
  opacity: ['colors'],
} as const satisfies FieldGroups;

/** What an element has in each screen size and each state. */
const version: FieldGroups = {
  width: ['size'],
  height: ['size'],
  position: ['position'],
  sticky: ['position'],
  rotation: ['position'],
  flow: ['position'],
  appearance: { ...colors, hover: colors },
};

const element: FieldGroups = {
  ...version,
  text: ['text'],
  alt: ['text'],
  label: ['text'],
  action: ['links'],
  links: { alt: ['text'], action: ['links'] },
  bind: { link: ['links'] },
  // Data gives a copy its texts and its links.
  fill: ['text', 'links', 'rest'],
  overrides: { '*': version },
  stateOverrides: { '*': version },
};

/** JSON that is the same for the same value, whatever the order of its keys. */
function stable(value: unknown) {
  return JSON.stringify(value, (_, item: unknown) =>
    item && typeof item === 'object' && !Array.isArray(item)
      ? Object.fromEntries(
          Object.entries(item).sort(([a], [b]) => (a < b ? -1 : 1)),
        )
      : item,
  );
}

/** The group of a value that a copy gives a prop, or that is its default. */
function propGroup(value: unknown): PropertyGroup {
  switch (typeof value) {
    case 'string':
      return 'text';
    case 'boolean':
      return 'rest';
    default:
      return 'links';
  }
}

/** Sorts what an element says about itself by group, as text to compare. */
function groupedValues(node: PageNode) {
  const values: Record<PropertyGroup, string[]> = {
    text: [],
    colors: [],
    size: [],
    position: [],
    links: [],
    rest: [],
  };

  function add(groups: readonly PropertyGroup[], path: string, value: unknown) {
    for (const group of groups) {
      values[group].push(`${path}=${stable(value)}`);
    }
  }

  function sort(fields: object, groups: FieldGroups, path: string) {
    for (const [field, value] of Object.entries(fields)) {
      const group = groups[field] ?? groups['*'] ?? ['rest'];

      if (value === undefined) {
        continue;
      }

      if (Array.isArray(group)) {
        add(group, `${path}/${field}`, value);
      } else {
        sort(value, group as FieldGroups, `${path}/${field}`);
      }
    }
  }

  const { id: _, parentId: __, ...fields } = node;

  if (fields.type === 'component') {
    const { props = {}, ...others } = fields;
    sort(others, element, '');

    for (const [prop, value] of Object.entries(props)) {
      add([propGroup(value)], `/props/${prop}`, value);
    }
  } else if ('links' in fields && fields.links && 'text' in fields.links) {
    const { text = [], ...links } = fields.links;
    sort({ ...fields, links }, element, '');
    // Words that open something are text, and what they open is a link.
    add(
      ['text'],
      '/links/text',
      text.map((part) => (isWordLink(part) ? part.words : part)),
    );
    add(
      ['links'],
      '/links/text',
      text.flatMap((part) => (isWordLink(part) ? [part.action] : [])),
    );
  } else {
    sort(fields, element, '');
  }

  return Object.fromEntries(
    Object.entries(values).map(([group, list]) => [
      group,
      list.sort().join('\n'),
    ]),
  ) as Record<PropertyGroup, string>;
}

function childrenOf({ nodes }: PageDocument, id: string | null) {
  return nodes.filter((node) => node.parentId === id).map((node) => node.id);
}

/** An element and everything inside it. */
function withContents(document: PageDocument, id: string): PageNode[] {
  return document.nodes
    .filter((node) => node.id === id)
    .flatMap((node) => [
      node,
      ...childrenOf(document, id).flatMap((child) =>
        withContents(document, child),
      ),
    ]);
}

/** Whether an element comes after the same ones of those beside it. */
function keepsPlace(before: PageDocument, after: PageDocument, node: PageNode) {
  const old = childrenOf(before, node.parentId);
  const current = childrenOf(after, node.parentId);

  function earlier(ids: string[], others: string[]) {
    return ids
      .slice(0, ids.indexOf(node.id))
      .filter((id) => others.includes(id))
      .sort()
      .join();
  }

  return (
    current.includes(node.id) && earlier(old, current) === earlier(current, old)
  );
}

/** What a page says about itself, which is of the element that holds all. */
function pageValues({ nodes: _, version: __, ...values }: PageDocument) {
  return stable(values);
}

function keepsElement(
  before: PageDocument,
  after: PageDocument,
  node: PageNode,
  groups: readonly PropertyGroup[],
) {
  const current = after.nodes.find(({ id }) => id === node.id);

  if (groups.includes('position') && !keepsPlace(before, after, node)) {
    return false;
  }

  if (groups.includes('rest')) {
    const keepsContents =
      childrenOf(before, node.id).sort().join() ===
      childrenOf(after, node.id).sort().join();

    if (
      !current ||
      !keepsContents ||
      (node.parentId === null && pageValues(before) !== pageValues(after))
    ) {
      return false;
    }
  }

  if (!current) {
    return true;
  }

  const old = groupedValues(node);
  const now = groupedValues(current);

  return groups.every((group) => old[group] === now[group]);
}

/**
 * The first locked element that a page would no longer keep as it was. It
 * stays where it is among what holds it, whatever the lock is for, since the
 * lock would end with it. Without `after`, the page is deleted.
 */
export function brokenLock(
  before: PageDocument,
  after: PageDocument | undefined,
  locks: readonly ElementLock[],
): PageNode | undefined {
  return locks
    .flatMap(({ elementId, groups }) =>
      before.nodes
        .filter(({ id }) => id === elementId)
        .map((node) => ({ node, groups })),
    )
    .find(({ node, groups }) => {
      const current = after?.nodes.find(({ id }) => id === node.id);

      return (
        !after ||
        current?.type !== node.type ||
        current.parentId !== node.parentId ||
        (node.type === 'component' &&
          current.type === 'component' &&
          node.component !== current.component) ||
        !withContents(before, node.id).every((item) =>
          keepsElement(before, after, item, groups),
        )
      );
    })?.node;
}

/** What a component gives a copy that does not say it itself. */
function defaultValues({ props }: Component, groups: readonly PropertyGroup[]) {
  return stable(
    props
      .filter((prop) => groups.includes(propGroup(prop.default)))
      .map((prop) => [prop.id, prop.default])
      .sort(),
  );
}

/**
 * The first locked element with a copy of a component in it that would look
 * different, because the component changes or is deleted.
 */
export function brokenCopy(
  document: PageDocument,
  locks: readonly ElementLock[],
  before: readonly Component[],
  after: readonly Component[],
): PageNode | undefined {
  /** Whether the copies among `nodes`, and those inside them, stay the same. */
  function keepsCopies(
    nodes: readonly PageNode[],
    groups: readonly PropertyGroup[],
  ): boolean {
    return nodes.every((node) => {
      const old =
        node.type === 'component'
          ? before.find(({ id }) => id === node.component)
          : undefined;

      if (!old) {
        return true;
      }

      const current = after.find(({ id }) => id === old.id);
      const [elementId] = childrenOf(old.design, null);

      return (
        current !== undefined &&
        elementId !== undefined &&
        defaultValues(old, groups) === defaultValues(current, groups) &&
        !brokenLock(old.design, current.design, [{ elementId, groups }]) &&
        keepsCopies(old.design.nodes, groups)
      );
    });
  }

  return locks
    .flatMap(({ elementId, groups }) => {
      const [node] = withContents(document, elementId);

      return node ? [{ node, groups }] : [];
    })
    .find(
      ({ node, groups }) =>
        !keepsCopies(withContents(document, node.id), groups),
    )?.node;
}
