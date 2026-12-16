import { describe, expect, it } from 'vite-plus/test';
import { printQuery } from '../src/display';
import { parseQuery } from '../src/parse';
import type { Query } from '../src/tree';
import { collections, ids, posts } from './fixtures';

function parsed(text: string) {
  const result = parseQuery(text, collections);

  if (!result.query) {
    throw new Error(result.problem.message);
  }

  return result.query;
}

function problem(text: string) {
  const result = parseQuery(text, collections);

  return result.problem;
}

describe('parseQuery', () => {
  it('names collections and fields by ID', () => {
    const query = parsed('SELECT title FROM posts WHERE price > 10');

    expect(query.from?.source).toEqual({
      type: 'collection',
      key: 's1',
      alias: null,
      collectionId: ids.posts,
    });
    expect(query.columns).toEqual([
      {
        type: 'expression',
        expression: { type: 'column', source: 's1', column: ids.title },
        alias: null,
      },
    ]);
    expect(query.where).toEqual({
      type: 'binary',
      operator: '>',
      left: { type: 'column', source: 's1', column: ids.price },
      right: { type: 'value', value: 10 },
    });
  });

  it('finds collections by address or name and fields by name in any case', () => {
    const query = parsed(
      `SELECT "published on", c.body FROM "Blog comments" AS c JOIN posts ON posts.id = c.post`,
    );

    expect(query.columns).toEqual([
      {
        type: 'expression',
        expression: { type: 'column', source: 's2', column: ids.publishedOn },
        alias: null,
      },
      {
        type: 'expression',
        expression: { type: 'column', source: 's1', column: ids.body },
        alias: null,
      },
    ]);
  });

  it('keeps the columns * stood for', () => {
    const query = parsed('SELECT * FROM authors');

    expect(query.columns).toEqual([
      {
        type: 'all',
        source: null,
        columns: ['id', 'slug', 'created_at', 'updated_at', ids.name].map(
          (column) => ({ type: 'column', source: 's1', column }),
        ),
      },
    ]);
  });

  it.each([
    ['DELETE FROM posts', 'Queries only read data, so DELETE is not allowed.'],
    [
      'INSERT INTO posts VALUES (1)',
      'Queries only read data, so INSERT is not allowed.',
    ],
    [
      'UPDATE posts SET title = 1',
      'Queries only read data, so UPDATE is not allowed.',
    ],
    ['DROP TABLE posts', 'Queries only read data, so DROP is not allowed.'],
    [
      "ATTACH DATABASE 'x' AS y",
      'Queries only read data, so ATTACH is not allowed.',
    ],
    [
      'SELECT * FROM posts; DELETE FROM posts',
      'Write one SELECT. A query runs a single statement.',
    ],
    [
      'SELECT * FROM posts; SELECT * FROM authors',
      'Write one SELECT. A query runs a single statement.',
    ],
    ['SELECT * FROM sqlite_master', 'No collection is called sqlite_master.'],
    [
      'SELECT * FROM collection_items',
      'No collection is called collection_items.',
    ],
    [
      'SELECT * FROM main.posts',
      'Name collections on their own, without a database.',
    ],
    [
      `SELECT * FROM "${ids.elsewhere}"`,
      `No collection is called ${ids.elsewhere}.`,
    ],
    [`SELECT * FROM "${ids.posts}"`, `No collection is called ${ids.posts}.`],
    ['SELECT nope FROM posts', 'No column is named nope.'],
    ['SELECT posts.nope FROM posts', 'posts has no column named nope.'],
    [
      'SELECT title FROM posts WHERE status = "draft"',
      `No column is named “draft”. Write text in single quotes, as 'draft'.`,
    ],
    [
      "SELECT load_extension('x') FROM posts",
      'Queries cannot use the function load_extension.',
    ],
    [
      'SELECT randomblob(1000000000) FROM posts',
      'Queries cannot use the function randomblob.',
    ],
    [
      'SELECT sqlite_version()',
      'Queries cannot use the function sqlite_version.',
    ],
    ['SELECT lower(title, 2) FROM posts', 'lower does not take 2 arguments.'],
    [
      'WITH x AS (SELECT 1) SELECT * FROM x',
      'WITH is not supported yet. Use a query in FROM instead.',
    ],
    [
      'SELECT title FROM posts UNION SELECT name FROM authors',
      'UNION and other combined queries are not supported yet.',
    ],
    [
      'SELECT * FROM posts WHERE title = ?',
      'Write parameters with a name, as :slug.',
    ],
    [
      'SELECT * FROM posts WHERE title = @x',
      'Write parameters with a name, as :slug.',
    ],
    [
      'SELECT * FROM posts WHERE count(*) > 1',
      'count(*) sums up rows, so it goes in the columns, HAVING or ORDER BY.',
    ],
    [
      'SELECT sum(max(price)) FROM posts',
      'max() cannot be inside another summary.',
    ],
    [
      'SELECT * FROM posts NATURAL JOIN authors',
      'Joins say how rows match with ON.',
    ],
    ['SELECT * FROM posts JOIN authors', 'Joins say how rows match with ON.'],
    [
      'SELECT * FROM posts JOIN authors USING (id)',
      'Say how rows match with ON instead of USING.',
    ],
    [
      'SELECT id FROM posts JOIN authors ON authors.id = posts.author',
      'id is a column of posts and authors. Say which, as in posts.id.',
    ],
    [
      'SELECT * FROM posts, posts',
      'Give each use of posts its own name with AS.',
    ],
    [
      'SELECT title AS a, price AS a FROM posts',
      'Two columns are named a. Give one another name with AS.',
    ],
    ['SELECT title FROM posts ORDER BY 3', 'There is no column 3 to use.'],
    [
      'SELECT * FROM (SELECT title FROM posts)',
      'Name a query in FROM with AS.',
    ],
    ['', 'Write a query.'],
  ])('refuses %s', (text, message) => {
    expect(problem(text)?.message).toBe(message);
  });

  it('refuses window functions and NULLS LAST, which it cannot read', () => {
    expect(
      problem('SELECT row_number() OVER (ORDER BY title) FROM posts'),
    ).not.toBeNull();
    expect(
      problem('SELECT title FROM posts ORDER BY title NULLS LAST'),
    ).not.toBeNull();
  });

  it('refuses queries too long, too deep or reading too much', () => {
    expect(problem(`SELECT '${'a'.repeat(20_000)}'`)?.message).toBe(
      'A query is 20000 characters or fewer.',
    );
    expect(
      problem(`SELECT ${'abs('.repeat(60)}1${')'.repeat(60)}`)?.message,
    ).toBe('This query nests too deeply.');
    expect(
      problem(
        `SELECT 1 FROM ${Array.from({ length: 17 }, (_, index) => `posts AS p${index}`).join(', ')}`,
      )?.message,
    ).toBe('A query reads 16 collections or fewer.');
  });

  it('asks for parentheses where the parser would group unlike SQLite', () => {
    const asked =
      'Add parentheses to show which parts go together, as in a OR (b AND c).';

    expect(
      problem('SELECT 1 FROM posts WHERE price = 1 OR price = 2 AND published')
        ?.message,
    ).toBe(asked);
    expect(problem('SELECT 1 FROM posts WHERE price = 1 < 2')?.message).toBe(
      asked,
    );
    expect(problem('SELECT price * 2 || title FROM posts')?.message).toBe(
      asked,
    );
    expect(
      problem('SELECT 1 FROM posts WHERE title LIKE slug = TRUE')?.message,
    ).toBe(asked);
    expect(
      problem('SELECT 1 FROM posts WHERE NOT (published) = TRUE')?.message,
    ).toBe(asked);

    const either = parsed(
      'SELECT 1 FROM posts WHERE price = 1 OR (price = 2 AND published)',
    ).where;
    const both = parsed(
      'SELECT 1 FROM posts WHERE price = 1 AND price = 2 OR published',
    ).where;

    expect(either).toMatchObject({
      operator: 'or',
      right: { operator: 'and' },
    });
    expect(both).toMatchObject({ operator: 'or', left: { operator: 'and' } });
  });

  it('marks where in the text a problem is', () => {
    const text = 'SELECT title, nope FROM posts';

    expect(problem(text)).toEqual({
      message: 'No column is named nope.',
      from: text.indexOf('nope'),
      to: text.indexOf('nope') + 4,
    });
  });

  it('marks where SQL stops making sense', () => {
    const text = 'SELECT title FROM posts WHERE';

    expect(problem(text)).toEqual({
      message: 'The query ends before it is finished.',
      from: text.length,
      to: text.length,
    });
    expect(problem('SELECT title FROM posts WHER x')?.message).toBe(
      'Check the SQL near “x”.',
    );
  });

  it('reads correlated queries, aliases and positions', () => {
    const query = parsed(
      `SELECT title AS heading, (SELECT count(*) FROM "blog-comments" AS c WHERE c.post = p.id) AS comments
       FROM posts AS p
       WHERE NOT EXISTS (SELECT 1 FROM authors WHERE authors.id = p.author AND name LIKE 'x%')
       GROUP BY 1
       HAVING comments > 0
       ORDER BY heading DESC, 2
       LIMIT 5, 10`,
    );

    expect(query.groupBy).toEqual([{ type: 'output', index: 0 }]);
    expect(query.having).toEqual({
      type: 'binary',
      operator: '>',
      left: { type: 'output', index: 1 },
      right: { type: 'value', value: 0 },
    });
    expect(query.orderBy).toEqual([
      { expression: { type: 'output', index: 0 }, direction: 'desc' },
      { expression: { type: 'output', index: 1 }, direction: 'asc' },
    ]);
    expect(query.limit).toEqual({ type: 'value', value: 10 });
    expect(query.offset).toEqual({ type: 'value', value: 5 });
  });
});

describe('printQuery', () => {
  const queries = [
    'SELECT * FROM posts',
    "SELECT title, price FROM posts WHERE price > 10 AND status IN ('draft', 'live') ORDER BY \"Published on\" DESC LIMIT 10 OFFSET 5",
    'SELECT status, count(*) AS total, avg(price) FROM posts GROUP BY status HAVING count(*) > 2',
    'SELECT p.title, a.name AS writer FROM posts AS p LEFT JOIN authors AS a ON a.id = p.author WHERE p.slug = :slug',
    "SELECT title FROM posts WHERE title LIKE '%' || :search || '%' AND NOT published",
    "SELECT CASE WHEN price > 10 THEN 'big' ELSE 'small' END AS size FROM posts",
    'SELECT title FROM posts WHERE id IN (SELECT post FROM "blog-comments") AND price BETWEEN 1 AND 5',
    'SELECT t.title FROM (SELECT title FROM posts WHERE published) AS t',
    "SELECT coalesce(title, 'it''s') || ' - ' || lower(slug) AS label FROM posts",
    "SELECT title FROM posts WHERE \"Published on\" > date('now', '-7 days') AND price IS NOT NULL",
    'SELECT -price, CAST(price AS INTEGER), (price + 1) * 2, price - (1 - 2) FROM posts',
    'SELECT DISTINCT status FROM posts',
    'SELECT authors.* FROM posts JOIN authors ON authors.id = posts.author',
    'SELECT title FROM posts AS p WHERE EXISTS (SELECT 1 FROM "blog-comments" AS c WHERE c.post = p.id) ORDER BY 1',
    "SELECT count(DISTINCT status), group_concat(title, ', ') FROM posts",
    "SELECT title FROM posts WHERE NOT (price > 1 OR price < 0) AND title GLOB 'A*'",
    "SELECT CURRENT_DATE, iif(published, 'yes', 'no') FROM posts",
    'SELECT 1',
    'SELECT count(*) AS "count", max(price) AS "read" FROM posts',
    'SELECT p.title, a.name FROM posts AS p, authors AS a',
    'SELECT 5 / 2.0 AS half, 1e3, 2.5, -(-2), price / 4.0 FROM posts',
  ];

  it.each(queries)('reads back what it writes: %s', (text) => {
    const query = parsed(text);
    const printed = printQuery(query, collections);

    expect(parsed(printed)).toEqual(query);
    expect(printQuery(parsed(printed), collections)).toBe(printed);
  });

  it('keeps whole reals real, and never writes -- for a double minus', () => {
    expect(
      printQuery(
        parsed('SELECT 5 / 2.0, 7 / 2., 1e3, 2, -(-2) FROM posts'),
        collections,
      ),
    ).toBe('SELECT 5 / 2.0, 7 / 2.0, 1000.0, 2, -(-2) FROM posts');
  });

  it('keeps DISTINCT, and writes names the parser reserves quoted', () => {
    expect(parsed('SELECT DISTINCT status FROM posts').distinct).toBe(true);
    expect(
      printQuery(
        parsed('SELECT DISTINCT status AS "count" FROM posts'),
        collections,
      ),
    ).toBe('SELECT DISTINCT Status AS "count" FROM posts');
    expect(
      printQuery(
        parsed('SELECT p.title FROM posts AS p, authors AS a'),
        collections,
      ),
    ).toBe('SELECT p.Title FROM posts AS p, authors AS a');
  });

  it('writes fields by their names now', () => {
    const query = parsed(
      'SELECT title FROM posts WHERE "Published on" > \'2026-01-01\'',
    );
    const renamed = [
      {
        ...posts,
        slug: 'articles',
        fields: posts.fields.map((field) =>
          field.id === ids.publishedOn ? { ...field, name: 'Released' } : field,
        ),
      },
    ];

    expect(printQuery(query, renamed)).toBe(
      "SELECT Title FROM articles WHERE Released > '2026-01-01'",
    );
  });

  it('writes * only while it still stands for the same columns', () => {
    const query: Query = parsed('SELECT * FROM authors');
    const grown = collections.map((collection) =>
      collection.id === ids.authors
        ? {
            ...collection,
            fields: [
              ...collection.fields,
              {
                id: ids.elsewhere,
                name: 'Email',
                type: 'text' as const,
                required: false,
              },
            ],
          }
        : collection,
    );

    expect(printQuery(query, collections)).toBe('SELECT * FROM authors');
    expect(printQuery(query, grown)).toBe(
      'SELECT id, slug, created_at, updated_at, Name FROM authors',
    );
  });
});
