import { describe, expect, it } from 'vite-plus/test';
import { describeQuery } from '../src/describe';
import { parseQuery } from '../src/parse';
import { readStoredQuery } from '../src/stored';
import { collections, ids, posts } from './fixtures';

function parsed(text: string) {
  const result = parseQuery(text, collections);

  if (!result.query) {
    throw new Error(result.problem.message);
  }

  return result.query;
}

describe('readStoredQuery', () => {
  it('accepts a tree the parser made, sent as JSON', () => {
    for (const text of [
      'SELECT * FROM posts',
      "SELECT title, count(*) AS n FROM posts p JOIN authors a ON p.author = a.id WHERE status = 'live' GROUP BY title ORDER BY n DESC LIMIT 5",
      'SELECT title FROM posts WHERE title = :slug',
    ]) {
      const query = JSON.parse(JSON.stringify(parsed(text)));

      expect(readStoredQuery(query, collections)).toEqual({
        query,
        problem: null,
      });
    }
  });

  it('refuses another project’s collection', () => {
    const query = parsed('SELECT title FROM posts');
    const changed = JSON.parse(
      JSON.stringify(query).replaceAll(ids.posts, ids.elsewhere),
    );

    expect(readStoredQuery(changed, collections).query).toBeNull();
  });

  it('refuses a function the check does not allow', () => {
    const query = parsed('SELECT lower(title) FROM posts');
    const changed = JSON.parse(
      JSON.stringify(query).replace('"lower"', '"load_extension"'),
    );

    expect(readStoredQuery(changed, collections).query).toBeNull();
  });

  it('refuses anything the parser would not make', () => {
    const query = parsed('SELECT title FROM posts');

    for (const value of [
      null,
      'SELECT 1',
      { ...query, extra: true },
      { ...query, columns: 'title' },
      { ...query, limit: { type: 'raw', sql: '1; DROP TABLE item_rows' } },
    ]) {
      expect(readStoredQuery(value, collections).query).toBeNull();
    }
  });

  it('keeps the columns of a stored `*` when the collection gets other fields', () => {
    const query = JSON.parse(
      JSON.stringify(
        parsed('SELECT * FROM (SELECT * FROM posts) AS p ORDER BY 2 LIMIT 3'),
      ),
    );
    const grown = collections.map((collection) =>
      collection.id === posts.id
        ? {
            ...collection,
            fields: [
              {
                id: '00000000-0000-4000-8000-0000000000ff',
                name: 'Summary',
                type: 'text' as const,
                required: false,
              },
              ...collection.fields.toReversed(),
            ],
          }
        : collection,
    );
    const read = readStoredQuery(query, grown).query;

    expect(read && describeQuery(read, grown).columns).toEqual(
      describeQuery(query, collections).columns,
    );

    const [all] = query.columns;

    for (const columns of [
      [{ ...all, extra: true }],
      [{ ...all, columns: [] }],
      [{ ...all, columns: [{ ...all.columns[0], column: ids.elsewhere }] }],
    ]) {
      expect(readStoredQuery({ ...query, columns }, grown).query).toBeNull();
    }
  });

  it('refuses a stored `*` with a column the collection no longer has', () => {
    const query = parsed('SELECT * FROM posts');
    const shrunk = collections.map((collection) => ({
      ...collection,
      fields: collection.fields.slice(1),
    }));

    expect(readStoredQuery(query, shrunk).query).toBeNull();
  });
});
