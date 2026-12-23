import { describe, expect, it } from 'vite-plus/test';
import { describeQuery, itemLookupParameter } from '../src/describe';
import { parseQuery } from '../src/parse';
import { collections, ids, posts } from './fixtures';

function described(text: string) {
  const result = parseQuery(text, collections);

  if (!result.query) {
    throw new Error(result.problem.message);
  }

  return describeQuery(result.query, collections);
}

describe('describeQuery', () => {
  it('names columns by field ID, by AS or as written', () => {
    expect(
      described('SELECT title, price * 2 AS doubled, count(*), slug FROM posts')
        .columns,
    ).toEqual([
      {
        key: ids.title,
        name: 'Title',
        type: 'text',
        field: { collectionId: ids.posts, fieldId: ids.title },
      },
      { key: 'doubled', name: 'doubled', type: 'number', field: null },
      { key: 'count(*)', name: 'count(*)', type: 'number', field: null },
      { key: 'slug', name: 'slug', type: 'text', field: null },
    ]);
  });

  it('tells apart columns of the same name from different collections', () => {
    const keys = described(
      'SELECT * FROM posts JOIN authors ON authors.id = posts.author',
    ).columns.map((column) => column.key);

    expect(keys.slice(0, 4)).toEqual([
      'id',
      'slug',
      'created_at',
      'updated_at',
    ]);
    expect(keys).toContain('authors.id');
    expect(keys).toContain(ids.name);
  });

  it('types columns through functions, queries and CASE', () => {
    expect(
      described(
        `SELECT coalesce("Published on", date('now')), upper(title),
          (SELECT max(price) FROM posts), CASE WHEN published THEN status END,
          price > 1, CAST(title AS INTEGER), author, created_at FROM posts`,
      ).columns.map((column) => column.type),
    ).toEqual([
      'date',
      'text',
      'number',
      'choice',
      'boolean',
      'number',
      'reference',
      'datetime',
    ]);
  });

  it('is one row when it takes the first row only', () => {
    expect(described('SELECT title FROM posts LIMIT 1').shape).toBe('one');
    expect(described('SELECT title FROM posts LIMIT 2').shape).toBe('list');
    expect(described('SELECT title FROM posts').shape).toBe('list');
  });

  it('finds the parameter an item is looked up by', () => {
    function lookup(sql: string) {
      return itemLookupParameter(parseQuery(sql, [posts]).query!);
    }

    expect(lookup('SELECT * FROM posts WHERE slug = :slug LIMIT 1')).toBe(
      'slug',
    );
    expect(lookup('SELECT * FROM posts WHERE price > 1 AND :post = slug')).toBe(
      'post',
    );
    // A related list reads the same address to leave its item out.
    expect(lookup('SELECT * FROM posts WHERE slug <> :slug')).toBeUndefined();
    expect(
      lookup('SELECT * FROM posts WHERE slug = :slug OR price > 1'),
    ).toBeUndefined();
  });

  it('types parameters by what they are compared with', () => {
    expect(
      described(
        `SELECT title FROM posts
         WHERE price > :least AND slug = :slug AND title LIKE :search
           AND "Published on" BETWEEN :from AND :to AND status IN (:status)
           AND :anything IS NOT NULL
         LIMIT :count`,
      ).parameters,
    ).toEqual([
      { name: 'least', type: 'number' },
      { name: 'slug', type: 'text' },
      { name: 'search', type: 'text' },
      { name: 'from', type: 'date' },
      { name: 'to', type: 'date' },
      { name: 'status', type: 'choice' },
      { name: 'anything', type: 'text' },
      { name: 'count', type: 'number' },
    ]);
  });
});
