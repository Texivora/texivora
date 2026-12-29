import type { PageDocument, PageNode } from './pages';

/** The elements with these IDs, and everything inside them. */
function hiddenNodes({ nodes }: PageDocument, elementIds: readonly string[]) {
  const parents = new Map(nodes.map(({ id, parentId }) => [id, parentId]));

  function isHidden(id: string | null | undefined): boolean {
    return !!id && (elementIds.includes(id) || isHidden(parents.get(id)));
  }

  return nodes.filter(({ id }) => isHidden(id));
}

/** A page without some elements, for someone who can't see them. */
export function withoutHidden(
  document: PageDocument,
  elementIds: readonly string[],
): PageDocument {
  const hidden = new Set(hiddenNodes(document, elementIds));

  return {
    ...document,
    nodes: document.nodes.filter((node) => !hidden.has(node)),
  };
}

/** Puts an element behind the one that it came after, of those still there. */
function placed(before: PageDocument, nodes: PageNode[], node: PageNode) {
  const beside = before.nodes.filter(
    ({ parentId }) => parentId === node.parentId,
  );
  const earlier = beside.slice(0, beside.indexOf(node)).reverse();
  const previous = earlier
    .map(({ id }) =>
      nodes.findIndex(
        (item) => item.id === id && item.parentId === node.parentId,
      ),
    )
    .find((index) => index >= 0);

  if (previous !== undefined) {
    return nodes.toSpliced(previous + 1, 0, node);
  }

  // The first of those beside it, right after what holds them.
  const parent = nodes.findIndex(({ id }) => id === node.parentId);

  return nodes.toSpliced(parent + 1, 0, node);
}

/**
 * Puts the elements back that someone could not see in the page they changed.
 * It gives nothing if that can't be done: what held one is gone, or something
 * new has its ID.
 */
export function withHidden(
  before: PageDocument,
  after: PageDocument,
  elementIds: readonly string[],
): PageDocument | undefined {
  let { nodes } = after;

  for (const node of hiddenNodes(before, elementIds)) {
    const isTaken = nodes.some(({ id }) => id === node.id);
    const hasParent =
      node.parentId === null || nodes.some(({ id }) => id === node.parentId);

    if (isTaken || !hasParent) {
      return undefined;
    }

    nodes = placed(before, nodes, node);
  }

  return { ...after, nodes };
}

/** Whether a page has the same as before in what someone can't see of it. */
export function keepsHidden(
  before: PageDocument,
  after: PageDocument,
  elementIds: readonly string[],
) {
  const [old, now] = [before, after].map((document) =>
    JSON.stringify(
      hiddenNodes(document, elementIds).sort((a, b) => (a.id < b.id ? -1 : 1)),
    ),
  );

  return old === now;
}
