import { mutationOptions } from '@tanstack/react-query';
import type { PageDocument, PageNode } from '@texivora/kernel';
import {
  createPage,
  getPage,
  listPages,
  listPageTargets,
} from '../../../../server/functions';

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

/**
 * The pages of the project's open apps that a collection item may link to.
 * Editors may list them; loaded again whenever a link picker opens.
 */
export function pageTargetsQueryOptions(projectId: string) {
  return {
    queryKey: ['page-targets', projectId],
    queryFn: () => listPageTargets({ data: { projectId } }),
    staleTime: 0,
  };
}

/** Creates a page and refreshes its app's page list. */
export function createPageMutationOptions() {
  return mutationOptions({
    mutationFn: createPage,
    onSettled: (_data, _error, { data }, _result, { client }) =>
      client.invalidateQueries({
        queryKey: pagesQueryOptions(data.projectId, data.partId).queryKey,
      }),
  });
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
