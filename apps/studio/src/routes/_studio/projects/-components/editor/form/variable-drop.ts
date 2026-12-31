import type { PageElement } from '@texivora/editor-plugin/elements';
import type { Component, PageDocument, PageNode } from '@texivora/kernel';
import { fillCopy } from '../../../-utils/component-fill';
import { insertValue } from '../../../-utils/text-template';
import type { LinkableVariable } from '../../../-utils/variables';
import { withNode } from './nodes';

/** The page with a variable dropped on an element, if the element takes it. */
export function dropVariable(
  document: PageDocument,
  targetId: string,
  variable: LinkableVariable,
  components: readonly Component[],
  elements: readonly PageElement[],
): PageDocument | undefined {
  const target = document.nodes.find((item) => item.id === targetId);

  if (!target || target.parentId === null) {
    return undefined;
  }

  if (target.type === 'component') {
    const component = components.find((item) => item.id === target.component);

    return (
      component && fillCopy(document, target.id, component, variable, elements)
    );
  }

  const columns = variable.columns.filter((item) =>
    target.type === 'image'
      ? item.type === 'image'
      : !['image', 'link', 'reference'].includes(item.type),
  );
  const column = columns.find((item) => item.field) ?? columns[0];

  if (!column) {
    return undefined;
  }

  const link = { variable: variable.variable.id, column: column.key };
  let next: PageNode | undefined;

  if (target.type === 'image') {
    next = { ...target, links: { ...target.links, image: link } };
  } else if (
    target.type === 'text' ||
    (target.type === 'rectangle' &&
      !target.list &&
      !target.isGroup &&
      !target.operation)
  ) {
    next = insertValue(target, link, null);
  }

  return next && withNode(document, next);
}
