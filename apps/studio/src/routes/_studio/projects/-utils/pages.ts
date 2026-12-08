import { type PageDocument, type PageNode } from '@texivora/kernel';
import { getPage, listPages } from '../../../../server/functions';

export function pagesQueryOptions(projectId: string) {
  return {
    queryKey: ['pages', projectId],
    queryFn: () => listPages({ data: { projectId } }),
    staleTime: 30_000,
  };
}

export function pageQueryOptions(projectId: string, pageId: string) {
  return {
    queryKey: ['page', projectId, pageId],
    queryFn: () => getPage({ data: { projectId, pageId } }),
    staleTime: 30_000,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
  };
}

export function addElement(
  document: PageDocument,
  selected: PageNode,
  type: PageNode['type'],
) {
  const parentId =
    selected.type === 'container' ? selected.id : selected.parentId;
  const id = crypto.randomUUID();
  const node: PageNode =
    type === 'container'
      ? {
          id,
          parentId,
          type,
          layout: 'vertical',
          gap: 'medium',
          padding: 'medium',
        }
      : type === 'text'
        ? {
            id,
            parentId: parentId!,
            type,
            text: 'New text',
            variant: 'paragraph',
          }
        : { id, parentId: parentId!, type, label: 'Button' };

  return { document: { ...document, nodes: [...document.nodes, node] }, id };
}

export function removeElement(document: PageDocument, id: string) {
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

export function moveElement(
  document: PageDocument,
  node: PageNode,
  direction: -1 | 1,
) {
  const siblings = document.nodes.filter(
    (item) => item.parentId === node.parentId,
  );
  const neighbor =
    siblings[siblings.findIndex((item) => item.id === node.id) + direction];

  if (!neighbor) {
    return document;
  }

  const nodes = [...document.nodes];
  const from = nodes.findIndex((item) => item.id === node.id);
  const to = nodes.findIndex((item) => item.id === neighbor.id);
  [nodes[from], nodes[to]] = [nodes[to]!, nodes[from]!];

  return { ...document, nodes };
}
