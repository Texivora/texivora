import { currentPageDocument } from '@texivora/kernel';
import type { QueryCollection } from '@texivora/queries';
import { describe, expect, it } from 'vite-plus/test';
import {
  addCollectionList,
  addListField,
} from '../src/routes/_studio/projects/-utils/layers';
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

describe('a field added to a list', () => {
  const link = {
    id: crypto.randomUUID(),
    name: 'Website',
    type: 'link',
    required: false,
  } as const;
  const featured = {
    id: crypto.randomUUID(),
    name: 'Featured',
    type: 'boolean',
    required: false,
  } as const;

  function placed() {
    return addCollectionList(
      createFreePage(),
      'root',
      collection([title, photo, link, featured]),
      variable,
      { x: 40, y: 40 },
    );
  }

  it('shows text, an image or a button at the end of the first item', () => {
    const list = placed();
    const item = list.document.nodes.find((node) => node.parentId === list.id)!;
    let document = list.document;

    for (const field of [photo, link, title]) {
      document = addListField(document, list.id, field, variable);
    }

    const added = document.nodes
      .filter((node) => node.parentId === item.id)
      .slice(1);

    expect(added).toMatchObject([
      {
        type: 'image',
        name: 'Photo',
        links: { image: { variable, column: photo.id } },
      },
      {
        type: 'rectangle',
        text: 'Website',
        links: { action: { variable, column: link.id } },
      },
      { type: 'text', links: { text: [{ variable, column: title.id }] } },
    ]);
    expect(added[0]).not.toHaveProperty('assetId');
    expect(currentPageDocument.safeParse(document).success).toBe(true);
  });

  it('adds nothing for a field it cannot show', () => {
    const list = placed();

    expect(addListField(list.document, list.id, featured, variable)).toBe(
      list.document,
    );
  });
});
