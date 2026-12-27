import { describe, expect, it } from 'vite-plus/test';
import { editPage, type PageEdit } from './page-edits';
import { createPageDocument, type PageDocument } from './pages';

function edited(edits: PageEdit[], document = createPageDocument()) {
  const result = editPage(document, edits);

  if (!result.success) {
    throw new Error(result.problem);
  }

  return result.document;
}

function problemOf(edits: PageEdit[], document = createPageDocument()) {
  const result = editPage(document, edits);

  return result.success ? undefined : result.problem;
}

function find(document: PageDocument, id: string) {
  return document.nodes.find((node) => node.id === id);
}

function childrenOf(document: PageDocument, parentId: string) {
  return document.nodes
    .filter((node) => node.parentId === parentId)
    .map(({ id }) => id);
}

/** A row of two cards with a title in the first. */
const cards: PageEdit = {
  do: 'add',
  elements: [
    {
      id: 'row',
      parentId: 'root',
      type: 'rectangle',
      layout: { direction: 'horizontal', gap: 16, padding: { top: 8 } },
    },
    { id: 'one', parentId: 'row', type: 'rectangle' },
    { id: 'title', parentId: 'one', type: 'text', text: 'One' },
    { id: 'two', parentId: 'row', type: 'rectangle' },
  ],
};

describe('editing a page in small steps', () => {
  it('fills in what a new element leaves out', () => {
    const page = edited([cards]);

    expect(find(page, 'row')).toMatchObject({
      width: { mode: 'fill' },
      height: { mode: 'hug' },
      text: '',
      layout: {
        direction: 'horizontal',
        gap: 16,
        padding: { top: 8, right: 0, bottom: 0, left: 0 },
        wrap: false,
      },
    });
    // A row does not stretch what is in it, and a stack does.
    expect(find(page, 'one')).toMatchObject({
      width: { mode: 'hug' },
      appearance: { fill: 'transparent' },
    });
    expect(find(page, 'title')).toMatchObject({
      width: { mode: 'fill' },
      variant: 'paragraph',
    });
  });

  it('puts elements where they are asked to go', () => {
    const page = edited([
      cards,
      {
        do: 'add',
        before: 'two',
        elements: [
          { id: 'middle', parentId: 'row', type: 'rectangle' },
          { id: 'inside', parentId: 'middle', type: 'text', text: 'Middle' },
        ],
      },
      { do: 'move', id: 'title', parentId: 'two' },
      { do: 'move', id: 'two', parentId: 'row', before: 'one' },
      { do: 'remove', id: 'middle' },
    ]);

    expect(childrenOf(page, 'row')).toEqual(['two', 'one']);
    expect(childrenOf(page, 'two')).toEqual(['title']);
    expect(find(page, 'inside')).toBeUndefined();
  });

  it('changes only what it is told to, and takes away what is null', () => {
    const page = edited([
      cards,
      {
        do: 'change',
        id: 'row',
        set: {
          appearance: { fill: '#112233', color: '#ffffff' },
          width: { mode: 'fixed', value: 400 },
        },
      },
      {
        do: 'change',
        id: 'row',
        set: {
          layout: { padding: { left: 4 } },
          appearance: { color: null },
          width: null,
          overrides: { compact: { layout: { direction: 'vertical' } } },
        },
      },
      { do: 'change', id: 'root', set: { appearance: { fill: '#fbf6ee' } } },
    ]);

    expect(find(page, 'row')).toMatchObject({
      width: { mode: 'fill' },
      appearance: { fill: '#112233' },
      layout: { gap: 16, padding: { top: 8, left: 4 } },
      overrides: { compact: { layout: { direction: 'vertical' } } },
    });
    expect(find(page, 'row')?.appearance).not.toHaveProperty('color');
    expect(find(page, 'root')).toMatchObject({
      parentId: null,
      appearance: { fill: '#fbf6ee' },
    });
  });

  it('says which element is wrong, and then changes nothing', () => {
    const page = edited([cards]);
    const wrong: [PageEdit, string][] = [
      [
        {
          do: 'add',
          elements: [{ id: 'dot', parentId: 'row', type: 'circle' }],
        },
        'Element "dot", width',
      ],
      [{ do: 'change', id: 'row', set: { colour: 'red' } }, '"colour"'],
      [{ do: 'change', id: 'row', set: { type: 'text' } }, 'its type'],
      [cards, 'already is an element "row"'],
      [{ do: 'remove', id: 'gone' }, 'no element "gone"'],
      [{ do: 'remove', id: 'root' }, 'cannot be removed'],
      [{ do: 'move', id: 'row', parentId: 'one' }, 'into itself'],
      [{ do: 'move', id: 'two', parentId: 'title' }, 'not a rectangle'],
      [
        { do: 'move', id: 'title', parentId: 'two', before: 'one' },
        'not in "two"',
      ],
    ];

    for (const [edit, problem] of wrong) {
      expect(
        problemOf([{ do: 'change', id: 'title', set: {} }, edit], page),
      ).toContain(problem);
    }

    expect(find(page, 'title')).toBeDefined();
  });
});
