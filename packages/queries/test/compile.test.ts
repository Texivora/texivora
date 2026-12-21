import { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, it } from 'vite-plus/test';
import type { QueryCollection } from '../src/collections';
import { type CompileOptions, compileQuery } from '../src/compile';
import { parseQuery } from '../src/parse';
import type { Query } from '../src/tree';
import { collections, ids, posts } from './fixtures';

type Row = Record<string, unknown>;

const items = `"items" AS (SELECT "id", "collection_id", "slug", "created_at", "updated_at", "draft" AS "values" FROM item_rows WHERE environment = 'development' AND deleted_at IS NULL)`;
let database: DatabaseSync;

function add(
  collectionId: string,
  id: string,
  values: Record<string, unknown>,
  environment = 'development',
) {
  database
    .prepare(
      'INSERT INTO item_rows VALUES (?, ?, ?, ?, 1767225600000, 1767225600000, ?, NULL, NULL)',
    )
    .run(id, collectionId, environment, id, JSON.stringify(values));
}

beforeEach(() => {
  database = new DatabaseSync(':memory:');
  database.exec(
    'CREATE TABLE item_rows (id TEXT, collection_id TEXT, environment TEXT, slug TEXT, created_at INTEGER, updated_at INTEGER, draft TEXT, published TEXT, deleted_at INTEGER)',
  );
  add(ids.authors, 'ada', { [ids.name]: 'Ada' });
  add(ids.authors, 'grace', { [ids.name]: 'Grace' });
  add(ids.posts, 'a', {
    [ids.title]: 'A',
    [ids.price]: 5,
    [ids.published]: true,
    [ids.status]: 'draft',
    [ids.author]: 'ada',
    [ids.publishedOn]: '2026-01-10',
    [ids.link]: { type: 'navigate', pageId: 'home' },
  });
  add(ids.posts, 'b', {
    [ids.title]: 'B',
    [ids.price]: 15,
    [ids.published]: false,
    [ids.status]: 'live',
    [ids.author]: 'grace',
  });
  add(ids.posts, 'c', {
    [ids.title]: 'C',
    [ids.price]: 25,
    [ids.published]: true,
    [ids.status]: 'live',
    [ids.publishedOn]: '2026-03-01',
  });
  add(ids.posts, 'live', { [ids.title]: 'Live', [ids.price]: 99 }, 'live');
  add(ids.comments, 'c1', { [ids.post]: 'a', [ids.body]: 'Nice' });
  add(ids.comments, 'c2', { [ids.post]: 'a', [ids.body]: 'Again' });
  add(ids.comments, 'c3', { [ids.post]: 'c', [ids.body]: 'Hm' });
});

function checked(
  text: string,
  against: readonly QueryCollection[] = collections,
) {
  const result = parseQuery(text, against);

  if (!result.query) {
    throw new Error(result.problem.message);
  }

  return result.query;
}

function sqlOf(
  query: Query,
  options: CompileOptions = {},
  against: readonly QueryCollection[] = collections,
) {
  const compiled = compileQuery(query, against, options);
  const tables = [items, ...compiled.tables].join(', ');

  return { compiled, sql: `WITH ${tables} ${compiled.strings.join('?')}` };
}

function run(
  text: string,
  parameters: Record<string, string | number | null> = {},
  options: CompileOptions = {},
) {
  const { compiled, sql } = sqlOf(checked(text), options);
  const rows = database
    .prepare(sql)
    .all(
      ...compiled.parameters.map((name) => parameters[name] ?? null),
    ) as Row[];

  return rows.map((row) =>
    Object.fromEntries(
      compiled.description.columns.map((column, index) => [
        column.key,
        row[`c${index}`],
      ]),
    ),
  );
}

describe('compileQuery', () => {
  it('reads only the rows its items hold', () => {
    expect(
      run('SELECT title FROM posts WHERE price > 10 ORDER BY price DESC'),
    ).toEqual([{ [ids.title]: 'C' }, { [ids.title]: 'B' }]);
  });

  it('joins collections along reference fields', () => {
    expect(
      run(
        'SELECT p.title, a.name AS writer FROM posts AS p LEFT JOIN authors AS a ON a.id = p.author ORDER BY p.title',
      ),
    ).toEqual([
      { [ids.title]: 'A', writer: 'Ada' },
      { [ids.title]: 'B', writer: 'Grace' },
      { [ids.title]: 'C', writer: null },
    ]);
  });

  it('groups, sums up and filters groups', () => {
    expect(
      run(
        'SELECT status, count(*) AS total, sum(price) FROM posts GROUP BY status HAVING total > 0 ORDER BY status',
      ),
    ).toEqual([
      { [ids.status]: 'draft', total: 1, 'sum(Price)': 5 },
      { [ids.status]: 'live', total: 2, 'sum(Price)': 40 },
    ]);
  });

  it('reads queries inside queries', () => {
    expect(
      run(
        `SELECT title, (SELECT count(*) FROM "blog-comments" AS c WHERE c.post = p.id) AS comments
         FROM posts AS p WHERE EXISTS (SELECT 1 FROM "blog-comments" WHERE post = p.id) ORDER BY 2 DESC`,
      ),
    ).toEqual([
      { [ids.title]: 'A', comments: 2 },
      { [ids.title]: 'C', comments: 1 },
    ]);
    expect(
      run(
        'SELECT t.title FROM (SELECT title, price AS c0 FROM posts) AS t WHERE t.c0 < 20 ORDER BY 1',
      ),
    ).toEqual([{ [ids.title]: 'A' }, { [ids.title]: 'B' }]);
  });

  it('binds parameters wherever they appear', () => {
    expect(
      run('SELECT title FROM posts WHERE slug = :slug OR title = :slug', {
        slug: 'b',
      }),
    ).toEqual([{ [ids.title]: 'B' }]);
    expect(
      run("SELECT title FROM posts WHERE title LIKE '%' || :search || '%'", {
        search: 'C',
      }),
    ).toEqual([{ [ids.title]: 'C' }]);
  });

  it('returns no more rows than it may', () => {
    const titles = (text: string, parameters = {}) =>
      run(text, parameters, { maximumRows: 2 }).length;

    expect(titles('SELECT title FROM posts')).toBe(2);
    expect(titles('SELECT title FROM posts LIMIT 10')).toBe(2);
    expect(titles('SELECT title FROM posts LIMIT 1')).toBe(1);
    // A negative limit sets none in SQLite, so the cap still holds.
    expect(titles('SELECT title FROM posts LIMIT -1')).toBe(2);
    expect(titles('SELECT title FROM posts LIMIT -1 OFFSET 2')).toBe(1);
    expect(titles('SELECT title FROM posts LIMIT :n', { n: '-1' })).toBe(2);
    expect(titles('SELECT title FROM posts LIMIT :n', { n: '1' })).toBe(1);
    expect(titles('SELECT title FROM posts LIMIT 2 OFFSET -5')).toBe(2);
  });

  it('computes numbers as SQLite does', () => {
    const numbers =
      '5 / 2 AS i, 5 / 2.0 AS r, 7 / 2. AS t, 1e1 / 4 AS e, -(-2) AS n';
    const direct = database.prepare(`SELECT ${numbers}`).get() as Row;
    const [compiled] = run(`SELECT ${numbers} FROM posts LIMIT 1`);

    expect(Object.values(compiled ?? {})).toEqual(Object.values(direct));
    expect(Object.values(direct)).toEqual([2, 2.5, 3.5, 2.5, 2]);
  });

  it('reads values as the types their fields hold, or as empty', () => {
    add(ids.posts, 'odd', { [ids.title]: ['no'], [ids.price]: 'cheap' });

    expect(
      run(
        'SELECT title, price, published, link, created_at FROM posts ORDER BY slug',
      ),
    ).toEqual([
      {
        [ids.title]: 'A',
        [ids.price]: 5,
        [ids.published]: 1,
        [ids.link]: '{"type":"navigate","pageId":"home"}',
        created_at: '2026-01-01T00:00:00.000Z',
      },
      expect.objectContaining({ [ids.title]: 'B', [ids.published]: 0 }),
      expect.objectContaining({ [ids.title]: 'C' }),
      expect.objectContaining({ [ids.title]: null, [ids.price]: null }),
    ]);
  });

  it('converts values stored before a field changed its type', () => {
    const read = (column: string, value: unknown) => {
      const id = ids[column as keyof typeof ids];
      database.exec("DELETE FROM item_rows WHERE id = 'changed'");
      add(ids.posts, 'changed', { [id]: value });
      const name = posts.fields.find((field) => field.id === id)!.name;

      return run(`SELECT \`${name}\` FROM posts WHERE slug = 'changed'`)[0]![
        id
      ];
    };

    const url = 'https://example.com';

    expect(read('title', 7)).toBe('7');
    expect(read('title', 2.5)).toBe('2.5');
    expect(read('title', true)).toBe('Yes');
    expect(read('title', { type: 'openUrl', url })).toBe(url);
    expect(read('price', ' 12.5 ')).toBe(12.5);
    expect(read('price', true)).toBe(1);
    expect(read('price', '12 euros')).toBeNull();
    expect(read('price', '2026-01-10')).toBeNull();
    expect(read('published', 'Yes')).toBe(1);
    expect(read('published', 'off')).toBe(0);
    expect(read('published', 3)).toBe(1);
    expect(read('published', 'maybe')).toBeNull();
    expect(read('publishedOn', '2026-01-10T09:30:00Z')).toBe('2026-01-10');
    expect(read('publishedOn', '2026-02-31')).toBeNull();
    expect(read('publishedOn', 'now')).toBeNull();
    expect(read('link', url)).toBe(url);
    expect(read('author', 7)).toBeNull();
  });

  it('never writes what a query says into its SQL', () => {
    const { sql } = sqlOf(
      checked(
        "SELECT title AS `x\"; DROP TABLE item_rows; --` FROM posts AS `p\"; --` WHERE title = 'x''; DROP TABLE item_rows; --'",
      ),
    );

    expect(sql).not.toContain('"; DROP');
    expect(sql).not.toContain('p";');
    expect(sql).toContain("'x''; DROP TABLE item_rows; --'");
    expect(database.prepare(sql).all()).toEqual([]);
    expect(
      database.prepare('SELECT count(*) AS n FROM item_rows').get(),
    ).toEqual({
      n: 9,
    });
  });

  it('refuses a tree that did not come from checking SQL', () => {
    const query = checked('SELECT lower(title) FROM posts WHERE price > 1');
    const tampered: Query[] = [
      {
        ...query,
        columns: [
          {
            type: 'expression',
            expression: {
              type: 'function',
              name: 'load_extension',
              distinct: false,
              args: [],
            },
            alias: null,
          },
        ],
      },
      {
        ...query,
        where: {
          type: 'binary',
          operator: '= 1; DROP TABLE item_rows; --' as '=',
          left: { type: 'value', value: 1 },
          right: { type: 'value', value: 1 },
        },
      },
      {
        ...query,
        from: query.from && {
          ...query.from,
          source: { ...query.from.source, key: 's1"; --' },
        },
      },
      {
        ...query,
        from: query.from && {
          ...query.from,
          source: {
            type: 'collection',
            key: 's1',
            alias: null,
            collectionId: ids.elsewhere,
          },
        },
      },
      {
        ...query,
        where: { type: 'parameter', name: 'x; --' },
      },
      {
        ...query,
        where: {
          type: 'cast',
          operand: { type: 'value', value: 1 },
          as: 'blob); --' as 'text',
        },
      },
    ];

    for (const tree of tampered) {
      expect(() => compileQuery(tree, collections)).toThrow(
        /The query cannot be compiled/,
      );
    }
  });

  it('refuses a field the collection no longer has', () => {
    const query = checked('SELECT title FROM posts');
    const without = [
      {
        ...posts,
        fields: posts.fields.filter((field) => field.id !== ids.title),
      },
    ];

    expect(() => compileQuery(query, without)).toThrow(/does not have/);
  });

  it('tells which columns come back, in order', () => {
    const { compiled } = sqlOf(
      checked(
        'SELECT p.*, a.name FROM posts AS p JOIN authors AS a ON a.id = p.author LIMIT 1',
      ),
    );

    expect(compiled.description.columns.map((column) => column.key)).toEqual([
      'id',
      'slug',
      'created_at',
      'updated_at',
      ...posts.fields.map((field) => field.id),
      ids.name,
    ]);
    expect(compiled.description.shape).toBe('one');
  });
});
