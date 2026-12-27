import { expect, it } from 'vite-plus/test';
import { pageChanges } from './page-changes';
import { editPage } from './page-edits';
import { createPageDocument } from './pages';

function edited(
  document: ReturnType<typeof createPageDocument>,
  edits: Parameters<typeof editPage>[1],
) {
  const result = editPage(document, edits);

  if (!result.success) {
    throw new Error(result.problem);
  }

  return result.document;
}

it('says what differs between two versions of a page', () => {
  const text = (id: string, parentId = 'root') => ({
    id,
    parentId,
    type: 'text' as const,
    text: `The ${id}`,
  });
  const box = (id: string) => ({
    id,
    parentId: 'root',
    type: 'rectangle' as const,
    name: `Box ${id}`,
  });
  const before = edited(createPageDocument(), [
    {
      do: 'add',
      elements: [text('one'), text('two'), text('three'), box('old')],
    },
    { do: 'add', elements: [text('inside', 'old')] },
  ]);
  const after = edited(before, [
    { do: 'change', id: 'one', set: { text: 'Another' } },
    { do: 'move', id: 'three', parentId: 'root', before: 'two' },
    { do: 'remove', id: 'old' },
    { do: 'add', elements: [box('new'), text('within', 'new')] },
  ]);

  expect(pageChanges(before, before)).toEqual({
    added: [],
    changed: [],
    removed: [],
  });
  // What is inside an element that comes or goes is not named too.
  expect(pageChanges(before, after)).toEqual({
    added: [{ id: 'new', name: 'Box new' }],
    changed: [
      { id: 'one', name: 'Another', before: 'The one' },
      { id: 'three', name: 'The three' },
    ],
    removed: [{ id: 'old', name: 'Box old' }],
  });
});
