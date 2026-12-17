import {
  currentPageDocument,
  emptyLayout,
  type PageDocument,
  type PageNode,
} from '@texivora/kernel';
import { addElement, type LayerBox } from './layers';
import type { LinkableVariable } from './variables';

export const variableDragType = 'application/x-texivora-variable';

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

/** A working list with one editable card; subsequent rows come from the canvas. */
export function insertVariableList(
  document: PageDocument,
  variable: LinkableVariable,
  box: LayerBox,
) {
  const root = document.nodes.find((node) => node.parentId === null);

  if (!root || variable.shape !== 'list' || variable.columns.length === 0) {
    return null;
  }

  const result = addElement(document, root.id, 'rectangle', box);
  const cardId = crypto.randomUUID();
  const fields: PageNode[] = variable.columns.slice(0, 8).map((column) => ({
    id: crypto.randomUUID(),
    parentId: cardId,
    type: 'text',
    variant: 'paragraph',
    width: { mode: 'fill' },
    height: { mode: 'hug' },
    text: column.name,
    links: { text: [{ variable: variable.variable.id, column: column.key }] },
  }));
  const nodes: PageNode[] = [
    ...result.document.nodes.map((node) =>
      node.id === result.id && node.type === 'rectangle'
        ? {
            ...node,
            name: variable.variable.name,
            height: { mode: 'hug' as const },
            layout: { ...emptyLayout, direction: 'vertical' as const, gap: 12 },
            links: { list: { variable: variable.variable.id } },
          }
        : node,
    ),
    {
      id: cardId,
      parentId: result.id,
      type: 'rectangle',
      name: 'List item',
      text: '',
      width: { mode: 'fill' },
      height: { mode: 'hug' },
      layout: {
        ...emptyLayout,
        direction: 'vertical',
        gap: 8,
        padding: { top: 16, right: 16, bottom: 16, left: 16 },
      },
    },
    ...fields,
  ];
  const parsed = currentPageDocument.safeParse({ ...document, nodes });

  return parsed.success ? { document: parsed.data, id: result.id } : null;
}
