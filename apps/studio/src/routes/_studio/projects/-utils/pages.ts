import { type PageDocument, type PageNode } from '@texivora/kernel';
import { getPage, listPages } from '../../../../server/functions';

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
  parentId: string,
  type: PageNode['type'],
  box: { x: number; y: number; width: number; height: number },
) {
  const id = crypto.randomUUID();
  const geometry = {
    id,
    parentId,
    x: box.x,
    y: box.y,
    width: { value: box.width, unit: 'px' as const },
    height: { value: box.height, unit: 'px' as const },
  };
  const node: PageNode =
    type === 'rectangle'
      ? {
          ...geometry,
          type,
          layout: 'free',
          gap: { value: 0, unit: 'px' },
          padding: { value: 0, unit: 'px' },
          text: '',
        }
      : type === 'circle'
        ? { ...geometry, type }
        : { ...geometry, type, text: 'New text', variant: 'paragraph' };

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
