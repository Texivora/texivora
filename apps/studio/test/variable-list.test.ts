import {
  createPageDocument,
  currentPageDocument,
  type Variable,
} from '@texivora/kernel';
import { expect, it } from 'vite-plus/test';
import {
  canRepeatList,
  insertVariableList,
} from '../src/routes/_studio/projects/-utils/variable-list';

it('creates one editable card with stable links, without adding generated rows to the document', () => {
  const variable: Variable = {
    id: crypto.randomUUID(),
    name: 'posts',
    source: { type: 'value', value: '' },
    scope: { project: true, apps: [], pages: [] },
    loading: 'automatic',
  };
  const result = insertVariableList(
    createPageDocument(),
    {
      variable,
      shape: 'list',
      columns: [{ key: 'title-id', name: 'Title', type: 'text', field: null }],
    },
    { x: 10, y: 20, width: 360, height: 200 },
  );

  expect(result).not.toBeNull();
  expect(currentPageDocument.safeParse(result!.document).success).toBe(true);
  const outer = result!.document.nodes.find((node) => node.id === result!.id)!;
  const inner = result!.document.nodes.find(
    (node) => node.parentId === outer.id,
  )!;
  expect(canRepeatList(result!.document, outer)).toBe(true);
  expect(canRepeatList(result!.document, inner)).toBe(false);
  expect(result!.document.nodes).toHaveLength(4);
  expect(
    result!.document.nodes.find((node) => node.id === result!.id),
  ).toMatchObject({ links: { list: { variable: variable.id } } });
  expect(result!.document.nodes.at(-1)).toMatchObject({
    text: 'Title',
    links: { text: [{ variable: variable.id, column: 'title-id' }] },
  });
});
