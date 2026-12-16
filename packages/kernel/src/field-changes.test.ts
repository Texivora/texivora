import { describe, expect, it } from 'vite-plus/test';
import type { CollectionField, CollectionFields } from './collections';
import {
  changedFields,
  convertItemValue,
  maximumRetiredFields,
  newlyRequiredFields,
  type RetiredCollectionFields,
  retiredValues,
  retireFields,
} from './field-changes';

const ids = {
  title: '00000000-0000-4000-8000-000000000001',
  price: '00000000-0000-4000-8000-000000000002',
  kind: '00000000-0000-4000-8000-000000000003',
  author: '00000000-0000-4000-8000-000000000004',
  authors: '00000000-0000-4000-8000-000000000005',
  people: '00000000-0000-4000-8000-000000000006',
  item: '00000000-0000-4000-8000-000000000007',
};
const title = {
  id: ids.title,
  name: 'Title',
  type: 'text',
  required: false,
} satisfies CollectionField;
const price = {
  id: ids.price,
  name: 'Price',
  type: 'number',
  required: false,
} satisfies CollectionField;
const kind = {
  id: ids.kind,
  name: 'Kind',
  type: 'choice',
  required: false,
  options: ['Guide', 'News'],
} satisfies CollectionField;
const author = {
  id: ids.author,
  name: 'Author',
  type: 'reference',
  required: false,
  collectionId: ids.authors,
} satisfies CollectionField;

function field<
  Type extends Exclude<CollectionField['type'], 'choice' | 'reference'>,
>(type: Type) {
  return { id: ids.price, name: 'Value', type, required: false };
}

describe('retiring fields', () => {
  it('retires fields left out, and restores retired fields listed again', () => {
    const retired = retireFields([title, price], [], [title], 10);

    expect(retired).toEqual([{ field: price, retiredAt: 10, erasedAt: null }]);
    expect(retireFields([title], retired, [title, price], 20)).toEqual([]);
  });

  it('forgets the oldest erased fields past the limit, never ones with values', () => {
    const full: RetiredCollectionFields = Array.from(
      { length: maximumRetiredFields },
      (_, index) => ({
        field: { ...title, id: crypto.randomUUID() },
        retiredAt: index,
        erasedAt: index < 2 ? index : null,
      }),
    );
    const next = retireFields([title, price], full, [title], 500);

    expect(next).toHaveLength(maximumRetiredFields);
    expect(next.some((entry) => entry.retiredAt === 0)).toBe(false);
    expect(next.at(-1)?.field).toEqual(price);

    const unerased = full.map((entry) => ({ ...entry, erasedAt: null }));
    expect(retireFields([title, price], unerased, [title], 500)).toHaveLength(
      maximumRetiredFields + 1,
    );
  });

  it('keeps the values of retired fields that were not erased', () => {
    const retired: RetiredCollectionFields = [
      { field: price, retiredAt: 1, erasedAt: null },
      { field: kind, retiredAt: 1, erasedAt: 2 },
    ];

    expect(
      retiredValues(retired, {
        [ids.title]: 'Kept by the save itself',
        [ids.price]: 12,
        [ids.kind]: 'Guide',
      }),
    ).toEqual({ [ids.price]: 12 });
  });
});

describe('changing fields', () => {
  it('finds fields whose type changed or whose choices lost options', () => {
    const asText = { ...price, type: 'text' } satisfies CollectionField;
    const fewer = { ...kind, options: ['Guide'] };
    const more = { ...kind, options: ['Guide', 'News', 'Review'] };

    expect(
      changedFields([title, price, kind], [title, asText, fewer]).map(
        (change) => change.field.id,
      ),
    ).toEqual([ids.price, ids.kind]);
    expect(changedFields([kind], [more])).toEqual([]);
    expect(
      changedFields([author], [{ ...author, collectionId: ids.people }]),
    ).toHaveLength(1);
    expect(changedFields([author], [{ ...author, name: 'Writer' }])).toEqual(
      [],
    );
    // A new field has nothing to convert.
    expect(changedFields([], [title])).toEqual([]);
  });

  it('finds fields that became required', () => {
    const current: CollectionFields = [title, price];

    expect(
      newlyRequiredFields(current, [
        { ...title, required: true },
        price,
        { ...kind, required: true },
      ]).map((entry) => entry.id),
    ).toEqual([ids.title, ids.kind]);
  });

  it('converts values that fit the new type and empties the rest', () => {
    const cases: [CollectionField, unknown, unknown][] = [
      [field('number'), ' 12.5 ', 12.5],
      [field('number'), 'about 5', undefined],
      [field('number'), true, 1],
      [field('text'), 12, '12'],
      [field('text'), false, 'No'],
      [
        field('text'),
        { type: 'openUrl', url: 'https://example.com' },
        'https://example.com',
      ],
      [field('text'), 'x'.repeat(501), undefined],
      [field('long-text'), 'x'.repeat(501), 'x'.repeat(501)],
      [field('boolean'), 'Yes', true],
      [field('boolean'), 'off', false],
      [field('boolean'), 0, false],
      [field('boolean'), 'maybe', undefined],
      [field('date'), '2026-03-04T10:00:00Z', '2026-03-04'],
      [field('date'), 'March 4', undefined],
      [kind, 'news', 'News'],
      [{ ...kind, options: ['Guide'] }, 'News', undefined],
      [
        field('link'),
        'https://example.com',
        { type: 'openUrl', url: 'https://example.com' },
      ],
      [
        field('link'),
        'ada@example.com',
        { type: 'email', address: 'ada@example.com' },
      ],
      [field('link'), 'not a link', undefined],
      [field('image'), 'Cover', undefined],
    ];

    for (const [target, value, expected] of cases) {
      expect(convertItemValue(value, target, title)).toEqual(expected);
    }
  });

  it('keeps item IDs only in references to the same collection', () => {
    const toPeople = { ...author, collectionId: ids.people };

    expect(convertItemValue(ids.item, author, author)).toBe(ids.item);
    expect(convertItemValue(ids.item, toPeople, author)).toBeUndefined();
    expect(convertItemValue(ids.item, author, title)).toBeUndefined();
    expect(convertItemValue(ids.item, author, field('image'))).toBeUndefined();
    expect(convertItemValue(ids.item, title, author)).toBeUndefined();
  });
});
