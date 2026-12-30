import { z } from 'zod';
import { nodeId } from './page-actions';
import {
  currentPageDocument,
  emptyLayout,
  type PageDocument,
  type PageNode,
  pageNode,
} from './pages';

const values = z.record(z.string(), z.unknown());

/**
 * An element as someone writes it, in the stored format without what has a
 * usual value. It is checked as an element once it is on its page.
 */
const newElement = z.looseObject({
  id: nodeId,
  parentId: nodeId,
  type: z.enum([
    'rectangle',
    'circle',
    'text',
    'image',
    'icon',
    'component',
    'plugin',
  ]),
});

const place = {
  /** The element it comes right before. Left out, it comes last. */
  before: nodeId.optional(),
};

/** One small change to a page. */
export const pageEdit = z.discriminatedUnion('do', [
  z.strictObject({
    do: z.literal('add'),
    /** Each after the element it is in. */
    elements: z.array(newElement).min(1).max(100),
    /** Where those go whose parent is already on the page. */
    ...place,
  }),
  z.strictObject({
    do: z.literal('change'),
    id: nodeId,
    /** Only what changes. A null goes back to the usual value. */
    set: values,
  }),
  z.strictObject({
    do: z.literal('move'),
    id: nodeId,
    parentId: nodeId,
    ...place,
  }),
  z.strictObject({ do: z.literal('remove'), id: nodeId }),
]);
export const pageEdits = z.array(pageEdit).min(1).max(100);

export type PageEdit = z.infer<typeof pageEdit>;
export type NewElement = z.infer<typeof newElement>;

type Values = Record<string, unknown>;

/** What is wrong with an edit, for whoever wrote it. */
class EditProblem extends Error {}

/** A node without an absolute position, so it flows in a stack. */
export function withoutPosition(node: PageNode): PageNode {
  const flowing = { ...node };
  delete flowing.position;

  return flowing;
}

/** A page without an element and everything inside it. */
export function removeElement(
  document: PageDocument,
  id: string,
): PageDocument {
  const removed = new Set([id]);
  let changed = true;

  while (changed) {
    changed = false;

    for (const node of document.nodes) {
      if (
        node.parentId &&
        removed.has(node.parentId) &&
        !removed.has(node.id)
      ) {
        removed.add(node.id);
        changed = true;
      }
    }
  }

  return {
    ...document,
    nodes: document.nodes.filter((node) => !removed.has(node.id)),
  };
}

function isValues(value: unknown): value is Values {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The fields whose own fields change one by one. Others change as a whole. */
const merged = new Set([
  'layout',
  'padding',
  'appearance',
  'overrides',
  'compact',
  'medium',
  'expanded',
]);

function merge(saved: Values, change: Values): Values {
  const result = { ...saved };

  for (const [key, value] of Object.entries(change)) {
    if (value === null) {
      delete result[key];
    } else if (merged.has(key) && isValues(value)) {
      const before = result[key];
      result[key] = merge(isValues(before) ? before : {}, value);
    } else {
      result[key] = value;
    }
  }

  return result;
}

/** Whether children of an element take its whole width unless they say so. */
function givesWidth(parent: PageNode) {
  return (
    parent.type === 'rectangle' &&
    (parent.layout.direction === 'vertical' ||
      (parent.layout.direction === 'horizontal' &&
        parent.layout.columns !== undefined))
  );
}

/** What an element of a type has unless it says something else. */
function usualValues(type: PageNode['type'], parent: PageNode): Values {
  const box = {
    width: { mode: givesWidth(parent) ? 'fill' : 'hug' },
    height: { mode: 'hug' },
  };

  switch (type) {
    case 'rectangle':
      return {
        ...box,
        layout: { ...emptyLayout, direction: 'vertical', align: 'stretch' },
        // Studio draws a shape without a fill in gray, which suits drawing by
        // hand and not a stack that only holds other elements.
        appearance: { fill: 'transparent' },
        text: '',
      };
    case 'text':
      return { ...box, variant: 'paragraph' };
    case 'image':
      // Its height has no usual value: until it loads, nothing says one.
      return { width: box.width, alt: '', fit: 'cover' };
    case 'icon':
      return {
        width: { mode: 'fixed', value: 24 },
        height: { mode: 'fixed', value: 24 },
        label: '',
      };
    case 'circle':
      return {};
    case 'component':
    case 'plugin':
      return box;
  }
}

/** An element as it is stored, or what is wrong with it. */
function readElement(value: Values, id: string) {
  const parsed = pageNode.safeParse(value);

  if (!parsed.success) {
    throw new EditProblem(
      parsed.error.issues
        .slice(0, 5)
        .map(
          (issue) =>
            `Element "${id}"${issue.path.length > 0 ? `, ${issue.path.join('.')}` : ''}: ${issue.message}`,
        )
        .join('\n'),
    );
  }

  return parsed.data;
}

function find(nodes: readonly PageNode[], id: string) {
  const node = nodes.find((item) => item.id === id);

  if (!node) {
    throw new EditProblem(`There is no element "${id}" on this page.`);
  }

  return node;
}

function findParent(nodes: readonly PageNode[], id: string) {
  const parent = find(nodes, id);

  if (parent.type !== 'rectangle') {
    throw new EditProblem(
      `Element "${id}" is not a rectangle, so nothing can be inside it.`,
    );
  }

  return parent;
}

/** The nodes with others put in, before a sibling or after all the rest. */
function insert(
  nodes: readonly PageNode[],
  added: PageNode,
  before: string | undefined,
) {
  if (before === undefined) {
    return [...nodes, added];
  }

  const sibling = find(nodes, before);

  if (sibling.parentId !== added.parentId) {
    throw new EditProblem(
      `Element "${before}" is not in "${added.parentId}", so "${added.id}" cannot come before it there.`,
    );
  }

  return nodes.flatMap((node) => (node === sibling ? [added, node] : [node]));
}

function addElements(
  document: PageDocument,
  { elements, before }: Extract<PageEdit, { do: 'add' }>,
): PageDocument {
  const own = new Set(elements.map(({ id }) => id));
  let { nodes } = document;

  for (const element of elements) {
    const parent = findParent(nodes, element.parentId);

    if (nodes.some(({ id }) => id === element.id)) {
      throw new EditProblem(
        `There already is an element "${element.id}" on this page.`,
      );
    }

    nodes = insert(
      nodes,
      readElement(
        merge(usualValues(element.type, parent), element),
        element.id,
      ),
      own.has(parent.id) ? undefined : before,
    );
  }

  return { ...document, nodes };
}

function changeElement(
  document: PageDocument,
  { id, set }: Extract<PageEdit, { do: 'change' }>,
): PageDocument {
  const node = find(document.nodes, id);
  const fixed = ['id', 'type', 'parentId'].find((key) =>
    Object.hasOwn(set, key),
  );

  if (fixed) {
    throw new EditProblem(
      `Element "${id}": its ${fixed} cannot change. Move it, or remove it and add another.`,
    );
  }

  const parent = node.parentId && find(document.nodes, node.parentId);
  // What is taken away goes back to what a new element has.
  const usual = parent ? usualValues(node.type, parent) : {};
  const changed = readElement(
    { ...merge(usual, merge(node, set)), parentId: node.parentId },
    id,
  );

  return {
    ...document,
    nodes: document.nodes.map((item) => (item === node ? changed : item)),
  };
}

function moveElement(
  document: PageDocument,
  { id, parentId, before }: Extract<PageEdit, { do: 'move' }>,
): PageDocument {
  const node = find(document.nodes, id);
  const inside = removeElement(document, id);

  if (node.parentId === null || before === id) {
    throw new EditProblem(`Element "${id}" cannot move there.`);
  }

  if (!inside.nodes.some((item) => item.id === parentId)) {
    find(document.nodes, parentId);

    throw new EditProblem(`Element "${id}" cannot move into itself.`);
  }

  findParent(inside.nodes, parentId);
  // Where it was placed says nothing about where it goes.
  const moved =
    node.parentId === parentId ? node : { ...withoutPosition(node), parentId };

  return {
    ...document,
    nodes: insert(
      document.nodes.filter((item) => item !== node),
      moved,
      before,
    ),
  };
}

function applyEdit(document: PageDocument, edit: PageEdit): PageDocument {
  switch (edit.do) {
    case 'add':
      return addElements(document, edit);
    case 'change':
      return changeElement(document, edit);
    case 'move':
      return moveElement(document, edit);
    case 'remove':
      if (find(document.nodes, edit.id).parentId === null) {
        throw new EditProblem('The page itself cannot be removed.');
      }

      return removeElement(document, edit.id);
  }
}

/**
 * A page with edits made to it in order, each to what the one before left. If
 * one cannot be made, none are, and `problem` says why.
 */
export function editPage(
  document: PageDocument,
  edits: readonly PageEdit[],
):
  | { success: true; document: PageDocument }
  | { success: false; problem: string } {
  try {
    const edited = currentPageDocument.safeParse(
      edits.reduce(applyEdit, document),
    );

    return edited.success
      ? { success: true, document: edited.data }
      : {
          success: false,
          problem: [
            ...new Set(edited.error.issues.map((issue) => issue.message)),
          ].join('\n'),
        };
  } catch (error) {
    if (error instanceof EditProblem) {
      return { success: false, problem: error.message };
    }

    throw error;
  }
}
