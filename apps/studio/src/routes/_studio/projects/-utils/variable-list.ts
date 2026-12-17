import type { PageDocument, PageNode } from '@texivora/kernel';

/** Nested list templates stay editable without multiplying generated copies. */
export function canRepeatList(document: PageDocument, node: PageNode) {
  let parent = document.nodes.find((item) => item.id === node.parentId);

  while (parent) {
    if (parent.type === 'rectangle' && parent.links?.list) {
      return false;
    }

    parent = document.nodes.find((item) => item.id === parent?.parentId);
  }

  return true;
}
