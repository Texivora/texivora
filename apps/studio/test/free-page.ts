import {
  createPageDocument,
  emptyLayout,
  type PageDocument,
} from '@texivora/kernel';

/**
 * A new page that places its content freely, as pages did before they
 * started as stacks. Tests of free placement start from it.
 */
export function createFreePage(): PageDocument {
  const document = createPageDocument();

  return {
    ...document,
    nodes: document.nodes.map((node) =>
      node.type === 'rectangle' ? { ...node, layout: emptyLayout } : node,
    ),
  };
}
