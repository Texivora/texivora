import { currentPageDocument } from '@texivora/kernel';
import type { QueryCollection } from '@texivora/queries';
import { describe, expect, it } from 'vite-plus/test';
import { addCollectionList } from '../src/routes/_studio/projects/-utils/layers';
import { createFreePage } from './free-page';

const variable = crypto.randomUUID();

function collection(fields: QueryCollection['fields']): QueryCollection {
  return { id: crypto.randomUUID(), name: 'Posts', slug: 'posts', fields };
}

const photo = {
  id: crypto.randomUUID(),
  name: 'Photo',
  type: 'image',
  required: false,
} as const;
const body = {
  id: crypto.randomUUID(),
  name: 'Body',
  type: 'long-text',
  required: false,
} as const;
const title = {
  id: crypto.randomUUID(),
  name: 'Title',
  type: 'text',
  required: false,
} as const;

describe('a list of a collection placed on a page', () => {
  it('repeats one item showing the title first and one more field', () => {
    const placed = addCollectionList(
      createFreePage(),
      'root',
      collection([photo, body, title]),
      variable,
      { x: 40, y: 40 },
    );
    const list = placed.document.nodes.find((node) => node.id === placed.id);
    const item = placed.document.nodes.find(
      (node) => node.parentId === placed.id,
    );
    const fields = placed.document.nodes.filter(
      (node) => node.parentId === item?.id,
    );

    expect(list).toMatchObject({
      type: 'rectangle',
      list: { variable },
      height: { mode: 'hug' },
    });
    expect(fields).toMatchObject([
      { variant: 'heading', links: { text: [{ variable, column: title.id }] } },
      {
        variant: 'paragraph',
        links: { text: [{ variable, column: body.id }] },
      },
    ]);
    expect(currentPageDocument.safeParse(placed.document).success).toBe(true);
  });

  it('grows with its rows in a stack too', () => {
    const page = createFreePage();
    const root = page.nodes[0]!;
    const stacked = {
      ...page,
      nodes: [
        {
          ...root,
          layout:
            root.type === 'rectangle'
              ? { ...root.layout, direction: 'vertical' as const }
              : undefined,
        } as typeof root,
      ],
    };
    const placed = addCollectionList(
      stacked,
      'root',
      collection([title]),
      variable,
      { x: 0, y: 0 },
    );

    expect(
      placed.document.nodes.find((node) => node.id === placed.id)?.height,
    ).toEqual({ mode: 'hug' });
  });

  it('starts with an empty item when no field reads as words', () => {
    const placed = addCollectionList(
      createFreePage(),
      'root',
      collection([photo]),
      variable,
      { x: 40, y: 40 },
    );

    expect(
      placed.document.nodes.filter((node) => node.parentId === placed.id),
    ).toHaveLength(1);
  });
});
