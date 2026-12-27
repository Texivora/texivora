import type { PageDocument, PageNode } from '@texivora/kernel';

/** The page's own frame, which holds every other element. */
export function pageFrameNode(document: PageDocument) {
  return document.nodes.find((node) => node.parentId === null)!;
}

/** The page with one element replaced. */
export function withNode(document: PageDocument, node: PageNode): PageDocument {
  return {
    ...document,
    nodes: document.nodes.map((item) => (item.id === node.id ? node : item)),
  };
}
