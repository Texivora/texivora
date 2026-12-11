import {
  emptyLayout,
  type PageDocument,
  type PageNode,
} from '@texivora/kernel';
import { getPage, listPages } from '../../../../server/functions';
import { type LayerBox, placeNode } from './layers';

/** A saved page as editor form values; an unset slug is empty. */
export function pageFormValues(page: {
  name: string;
  document: PageDocument;
  slug: string | null;
  title: string;
  description: string;
}) {
  return {
    name: page.name,
    document: page.document,
    slug: page.slug ?? '',
    title: page.title,
    description: page.description,
  };
}

export function pagesQueryOptions(projectId: string, partId: string) {
  return {
    queryKey: ['pages', projectId, partId],
    queryFn: () => listPages({ data: { projectId, partId } }),
    staleTime: 30_000,
  };
}

export function pageQueryOptions(
  projectId: string,
  partId: string,
  pageId: string,
) {
  return {
    queryKey: ['page', projectId, partId, pageId],
    queryFn: () => getPage({ data: { projectId, partId, pageId } }),
    staleTime: 30_000,
    refetchOnWindowFocus: false,
    refetchOnMount: false,
  };
}

export function addElement(
  document: PageDocument,
  parentId: string,
  type: PageNode['type'],
  box: LayerBox,
) {
  const id = crypto.randomUUID();
  const size = { mode: 'fixed' as const, value: 1 };
  const geometry = { id, parentId, width: size, height: size };
  const created: PageNode =
    type === 'rectangle'
      ? { ...geometry, type, layout: emptyLayout, text: '' }
      : type === 'circle'
        ? { ...geometry, type }
        : { ...geometry, type, text: 'New text', variant: 'paragraph' };
  const node = placeNode(
    created,
    document.nodes.find((item) => item.id === parentId),
    box,
  );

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
