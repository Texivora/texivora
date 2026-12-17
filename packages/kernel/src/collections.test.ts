import { describe, expect, it } from 'vite-plus/test';
import {
  type CollectionFields,
  collectionFields,
  itemReferences,
  itemTitle,
  itemValues,
  missingRequiredFields,
  referencedCollections,
  sampleItemCount,
  sampleItemValues,
  storedCollectionFields,
} from './collections';

const ids = {
  title: '00000000-0000-4000-8000-000000000001',
  body: '00000000-0000-4000-8000-000000000002',
  price: '00000000-0000-4000-8000-000000000003',
  cover: '00000000-0000-4000-8000-000000000004',
  more: '00000000-0000-4000-8000-000000000005',
  kind: '00000000-0000-4000-8000-000000000006',
  author: '00000000-0000-4000-8000-000000000007',
  posts: '00000000-0000-4000-8000-000000000008',
  people: '00000000-0000-4000-8000-000000000009',
};
const fields: CollectionFields = collectionFields.parse([
  { id: ids.title, name: 'Title', type: 'text', required: true },
  { id: ids.body, name: 'Body', type: 'long-text' },
  { id: ids.price, name: 'Price', type: 'number' },
  { id: ids.cover, name: 'Cover', type: 'image' },
  { id: ids.more, name: 'Read more', type: 'link' },
  { id: ids.kind, name: 'Kind', type: 'choice', options: ['News', 'Guide'] },
  {
    id: ids.author,
    name: 'Author',
    type: 'reference',
    collectionId: ids.people,
  },
]);

describe('collection fields', () => {
  it('needs a field to save, but reads a stored collection without one', () => {
    expect(collectionFields.safeParse([]).success).toBe(false);
    expect(storedCollectionFields.parse([])).toEqual([]);
  });

  it('refuses two fields with the same ID or name', () => {
    expect(
      collectionFields.safeParse([
        { id: ids.title, name: 'Title', type: 'text' },
        { id: ids.title, name: 'Other', type: 'text' },
      ]).success,
    ).toBe(false);
    expect(
      collectionFields.safeParse([
        { id: ids.title, name: 'Title', type: 'text' },
        { id: ids.body, name: 'title', type: 'long-text' },
      ]).success,
    ).toBe(false);
  });

  it('refuses more than 30 fields and choices without options', () => {
    expect(
      collectionFields.safeParse(
        Array.from({ length: 31 }, (_, index) => ({
          id: crypto.randomUUID(),
          name: `Field ${index}`,
          type: 'text',
        })),
      ).success,
    ).toBe(false);
    expect(
      collectionFields.safeParse([
        { id: ids.kind, name: 'Kind', type: 'choice', options: [] },
      ]).success,
    ).toBe(false);
  });

  it('needs a reference field to name its collection', () => {
    expect(
      collectionFields.safeParse([
        { id: ids.author, name: 'Author', type: 'reference' },
      ]).success,
    ).toBe(false);
  });

  it('lists the other collections reference fields point at, once each', () => {
    const selfAndOthers = [
      ...fields,
      {
        id: ids.body,
        name: 'Editor',
        type: 'reference' as const,
        required: false,
        collectionId: ids.people,
      },
      {
        id: ids.price,
        name: 'Related',
        type: 'reference' as const,
        required: false,
        collectionId: ids.posts,
      },
    ];

    expect(referencedCollections(ids.posts, selfAndOthers)).toEqual([
      ids.people,
    ]);
  });
});

describe('item values', () => {
  it('checks each value against its field and drops removed fields', () => {
    const values = itemValues(fields).parse({
      [ids.title]: ' Hello ',
      [ids.price]: 12.5,
      [ids.kind]: 'Guide',
      [ids.more]: { type: 'openUrl', url: 'https://example.com' },
      removed: 'kept until saved',
    });

    expect(values).toEqual({
      [ids.title]: 'Hello',
      [ids.price]: 12.5,
      [ids.kind]: 'Guide',
      [ids.more]: { type: 'openUrl', url: 'https://example.com' },
    });
    expect(itemValues(fields).safeParse({ [ids.kind]: 'Recipe' }).success).toBe(
      false,
    );
    expect(
      itemValues(fields).safeParse({
        [ids.more]: { type: 'openUrl', url: 'javascript:alert(1)' },
      }).success,
    ).toBe(false);
  });

  it('lets drafts leave required fields empty, but not complete items', () => {
    expect(itemValues(fields).safeParse({ [ids.title]: '' }).success).toBe(
      true,
    );
    expect(
      itemValues(fields, { complete: true }).safeParse({ [ids.title]: '' })
        .success,
    ).toBe(false);
    expect(missingRequiredFields(fields, { [ids.title]: '' })).toEqual([
      'Title',
    ]);
    expect(missingRequiredFields(fields, { [ids.title]: 'Hi' })).toEqual([]);
  });

  it('finds the title and the assets, pages and items an item points at', () => {
    const page = crypto.randomUUID();
    const asset = crypto.randomUUID();
    const person = crypto.randomUUID();
    const values = {
      [ids.title]: 'Hello',
      [ids.cover]: asset,
      [ids.more]: { type: 'navigate' as const, pageId: page },
      [ids.author]: person,
    };

    expect(itemTitle(fields, values)).toBe('Hello');
    expect(itemReferences(fields, values)).toEqual({
      assetIds: [asset],
      pageIds: [page],
      items: [{ collectionId: ids.people, itemId: person }],
    });
    expect(itemValues(fields).safeParse({ [ids.author]: 'Ada' }).success).toBe(
      false,
    );
  });
});

describe('sample items', () => {
  it('uses the requested bounded sample count', () => {
    expect(sampleItemValues(fields, 7)).toHaveLength(7);
    expect(sampleItemValues(fields, 100)).toHaveLength(100);

    for (const count of [0, -1, 1.5, 101]) {
      expect(() => sampleItemValues(fields, count)).toThrow();
    }
  });
  it('fills every field that can be made up, with values the fields accept', () => {
    const samples = sampleItemValues(fields);

    expect(samples).toHaveLength(sampleItemCount);

    for (const values of samples) {
      expect(itemValues(fields).parse(values)).toEqual(values);
    }

    expect(samples[1]).toEqual({
      [ids.title]: 'Title 2',
      [ids.body]: 'Sample body for item 2.',
      [ids.price]: 20,
      [ids.kind]: 'Guide',
    });
  });

  it('leaves images, links and references empty, so samples point at nothing', () => {
    for (const values of sampleItemValues(fields)) {
      expect(itemReferences(fields, values)).toEqual({
        assetIds: [],
        pageIds: [],
        items: [],
      });
    }
  });
});
