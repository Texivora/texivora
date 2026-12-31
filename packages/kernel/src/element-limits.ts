import { z } from 'zod';
import {
  applyProps,
  type Component,
  copyValues,
  expandCopies,
  nodeTemplate,
} from './components';
import { isWordLink, joinedWords, type TextTemplate } from './page-links';
import type { PageDocument, PageNode } from './pages';

/** What of an element can stay as it is. `rest` is all that no other one has. */
export const propertyGroup = z.enum([
  'text',
  'colors',
  'size',
  'position',
  'links',
  'rest',
]);
export type PropertyGroup = z.infer<typeof propertyGroup>;

/**
 * What someone can't change of an element and of everything inside it. Without
 * an element, it is about all of them.
 */
export type ElementLimit = {
  elementId: string | undefined;
  groups: readonly PropertyGroup[];
};

/**
 * The limits on elements of a page or a component, which their targets name
 * first. One without parts is about everything.
 */
export function elementLimits(
  limits: readonly {
    target: readonly string[];
    parts: readonly string[];
  }[],
  resourceId: string,
): ElementLimit[] {
  return limits
    .filter(({ target }) => target[0] === resourceId)
    .map(({ target, parts }) => ({
      elementId: target[1],
      groups: propertyGroup.options.filter(
        (group) => parts.length === 0 || parts.includes(group),
      ),
    }));
}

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
  // What a copy's data gives what it is drawn as. The text says its own part,
  // and where the data comes from is up to the copy.
  filled: { action: ['links'], visible: ['rest'], hidden: ['rest'], '*': [] },
  // Data gives a copy its texts and its links, and a list how it is laid out.
  fill: {
    variable: ['text', 'links', 'rest'],
    props: ['text', 'links', 'rest'],
    // The most copies it shows decides which texts and links there are.
    list: { limit: ['text', 'links', 'rest'], '*': ['rest'] },
  },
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

/** What an element says in parts, some of which can open something. */
function textParts(node: PageNode): TextTemplate {
  const own = 'text' in node ? node.text : undefined;

  return nodeTemplate(node) ?? (own ? [own] : []);
}

/** The same without what its words open. */
function plainText(node: PageNode) {
  return joinedWords(
    textParts(node).map((part) => (isWordLink(part) ? part.words : part)),
  );
}

/** How far into a text each of its links is. */
function linkPlaces(node: PageNode) {
  const parts = textParts(node);

  return parts.flatMap((part, index) =>
    isWordLink(part)
      ? [
          parts
            .slice(0, index)
            .map((item) => {
              if (isWordLink(item)) {
                return item.words;
              }

              return typeof item === 'string' ? item : '\n';
            })
            .join('').length,
        ]
      : [],
  );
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

  if (fields.type === 'plugin') {
    // Only the plugin knows what a value or its CSS changes, so all of it can.
    const { props, data, css, ...others } = fields;
    sort(others, element, '');
    add(propertyGroup.options, '/plugin', { props, data, css });
  } else if (fields.type === 'component') {
    const { props = {}, ...others } = fields;
    sort(others, element, '');

    for (const [prop, value] of Object.entries(props)) {
      add([propGroup(value)], `/props/${prop}`, value);
    }
  } else {
    const { text: _own, ...others } = { text: undefined, ...fields };
    const links = 'links' in fields ? fields.links : undefined;
    const { text: _text, ...otherLinks } = { text: undefined, ...links };
    sort({ ...others, links: otherLinks }, element, '');
    // What a text says is the same whether or not some of its words open
    // something. Which words do, and what they open, are links.
    add(['text'], '/text', plainText(node));
    add(['links'], '/links/text', textParts(node).filter(isWordLink));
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

/** The element that a limit is about, which holds all others if it names none. */
function limitedNode({ nodes }: PageDocument, { elementId }: ElementLimit) {
  return nodes.find(({ id, parentId }) =>
    elementId === undefined ? parentId === null : id === elementId,
  );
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

  if (!current) {
    return false;
  }

  if (groups.includes('position') && !keepsPlace(before, after, node)) {
    return false;
  }

  if (groups.includes('rest')) {
    const keepsContents =
      childrenOf(before, node.id).sort().join() ===
      childrenOf(after, node.id).sort().join();

    if (
      !keepsContents ||
      (node.parentId === null && pageValues(before) !== pageValues(after))
    ) {
      return false;
    }
  }

  // The same words can be in a text more than once. While it says the same, a
  // link stays where it is. Text around it can change without moving the link.
  if (
    groups.includes('links') &&
    stable(plainText(node)) === stable(plainText(current)) &&
    stable(linkPlaces(node)) !== stable(linkPlaces(current))
  ) {
    return false;
  }

  const old = groupedValues(node);
  const now = groupedValues(current);

  return groups.every((group) => old[group] === now[group]);
}

/**
 * The first element that a page would no longer keep as a limit wants it. It
 * stays in what holds it, and what is inside it stays there, whatever the limit
 * is about, since it would end with that. Without `after`, the page is deleted.
 */
export function brokenLimit(
  before: PageDocument,
  after: PageDocument | undefined,
  limits: readonly ElementLimit[],
): PageNode | undefined {
  return limits
    .flatMap((limit) => {
      const node = limitedNode(before, limit);

      return node ? [{ node, groups: limit.groups }] : [];
    })
    .find(({ node, groups }) => {
      const current = after?.nodes.find(({ id }) => id === node.id);
      const contents = new Set(
        (after ? withContents(after, node.id) : []).map(({ id }) => id),
      );

      return (
        !after ||
        current?.type !== node.type ||
        current.parentId !== node.parentId ||
        (node.type === 'component' &&
          current.type === 'component' &&
          node.component !== current.component) ||
        !withContents(before, node.id).every(
          (item) =>
            contents.has(item.id) && keepsElement(before, after, item, groups),
        )
      );
    })?.node;
}

/** A component's design with the defaults of its props. */
function drawnDesign(item: Component) {
  return applyProps(item, copyValues(item, {}));
}

/**
 * The first such element of a component that would no longer be as it was, in
 * its design or in what the defaults of its props make of it. Without
 * `after`, the component is deleted.
 */
export function brokenDesign(
  before: Component,
  after: Component | undefined,
  limits: readonly ElementLimit[],
): PageNode | undefined {
  return (
    brokenLimit(before.design, after?.design, limits) ??
    (after && brokenLimit(drawnDesign(before), drawnDesign(after), limits))
  );
}

/**
 * The first such element with a copy of a component in it that would look
 * different, because the component changes or is deleted. What a copy says
 * itself, such as its size, hides what its component says of that.
 */
export function brokenCopy(
  document: PageDocument,
  limits: readonly ElementLimit[],
  before: readonly Component[],
  after: readonly Component[],
): PageNode | undefined {
  if (limits.length === 0) {
    return undefined;
  }

  /** Whether a component of a copy among `nodes`, or inside it, is deleted. */
  function losesComponent(nodes: readonly PageNode[]): boolean {
    return nodes.some((node) => {
      const item =
        node.type === 'component'
          ? before.find(({ id }) => id === node.component)
          : undefined;

      return (
        item !== undefined &&
        (after.every(({ id }) => id !== item.id) ||
          losesComponent(item.design.nodes))
      );
    });
  }

  const drawn = expandCopies(document, before);
  const redrawn = expandCopies(document, after);

  return limits
    .flatMap((limit) => {
      const node = limitedNode(document, limit);

      return node ? [{ node, limit }] : [];
    })
    .find(
      ({ node, limit }) =>
        losesComponent(withContents(document, node.id)) ||
        brokenLimit(drawn, redrawn, [limit]),
    )?.node;
}
