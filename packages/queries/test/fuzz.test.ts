import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vite-plus/test';
import { compileQuery } from '../src/compile';
import { printQuery } from '../src/display';
import { parseQuery } from '../src/parse';
import { collections } from './fixtures';

// A small seeded generator, so a failure always comes back the same way.
function generator(seed: number) {
  let state = seed;

  function next() {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;

    return state / 2_147_483_648;
  }

  function pick<T>(choices: readonly T[]): T {
    return choices[Math.floor(next() * choices.length)] as T;
  }

  return { next, pick };
}

const pieces = [
  'SELECT',
  'FROM',
  'WHERE',
  'posts',
  'authors',
  '"blog-comments"',
  'p',
  'AS',
  'title',
  'price',
  'p.title',
  '"Published on"',
  'count(*)',
  'lower(',
  ')',
  '(',
  ',',
  '=',
  '>',
  'AND',
  'OR',
  'NOT',
  'IN',
  'LIKE',
  "'x'",
  "'it''s'",
  "'; DROP TABLE item_rows; --'",
  '1',
  '-2.5',
  ':slug',
  'JOIN',
  'ON',
  'GROUP BY',
  'ORDER BY',
  'LIMIT',
  'DESC',
  'NULL',
  'IS',
  '*',
  ';',
  'PRAGMA',
  'DELETE',
  'sqlite_master',
  'UNION',
];
const columns = ['title', 'price', 'status', 'slug', 'id', '"Published on"'];
const values = ["'x'", "'it''s'", '10', '-1.5', ':slug', 'NULL', 'TRUE'];
const comparisons = ['=', '!=', '<', '>=', 'LIKE', 'IS', 'IS NOT'];

function condition(
  random: ReturnType<typeof generator>,
  depth: number,
): string {
  if (depth > 2 || random.next() < 0.4) {
    return `${random.pick(columns)} ${random.pick(comparisons)} ${random.pick(values)}`;
  }

  return random.pick([
    () =>
      `(${condition(random, depth + 1)} AND ${condition(random, depth + 1)})`,
    () =>
      `(${condition(random, depth + 1)} OR ${condition(random, depth + 1)})`,
    () => `NOT (${condition(random, depth + 1)})`,
    () =>
      `${random.pick(columns)} IN (${random.pick(values)}, ${random.pick(values)})`,
    () =>
      `${random.pick(columns)} BETWEEN ${random.pick(values)} AND ${random.pick(values)}`,
    () =>
      `EXISTS (SELECT 1 FROM "blog-comments" AS c WHERE c.post = posts.id AND ${condition(random, depth + 1)})`,
  ])();
}

function query(random: ReturnType<typeof generator>) {
  const grouped = random.next() < 0.3;
  const selected = grouped
    ? 'status, count(*) AS total, max(price)'
    : random.pick([
        '*',
        'title, price * 2 AS doubled',
        'DISTINCT status AS "count"',
        "lower(title) || ' ' || coalesce(status, 'none') AS label",
        'title, (SELECT count(*) FROM "blog-comments" AS c WHERE c.post = posts.id) AS comments',
      ]);
  const parts = [`SELECT ${selected} FROM posts`];

  if (random.next() < 0.7) {
    parts.push(`WHERE ${condition(random, 0)}`);
  }

  if (grouped) {
    parts.push('GROUP BY status');
  }

  if (random.next() < 0.5) {
    parts.push(
      `ORDER BY ${random.pick(['1', grouped ? 'total' : 'title', '1 DESC'])}`,
    );
  }

  if (random.next() < 0.5) {
    parts.push(`LIMIT ${random.pick(['1', '5', ':slug', '-1'])}`);
  }

  return parts.join(' ');
}

function database() {
  const opened = new DatabaseSync(':memory:');

  opened.exec(
    'CREATE TABLE item_rows (id TEXT, collection_id TEXT, slug TEXT, created_at INTEGER, updated_at INTEGER, draft TEXT)',
  );

  return opened;
}

function prepared(opened: DatabaseSync, text: string) {
  const result = parseQuery(text, collections);

  if (!result.query) {
    return null;
  }

  const compiled = compileQuery(result.query, collections, { maximumRows: 10 });
  const tables = [
    `"items" AS (SELECT "id", "collection_id", "slug", "created_at", "updated_at", "draft" AS "values" FROM item_rows)`,
    ...compiled.tables,
  ];

  opened
    .prepare(`WITH ${tables.join(', ')} ${compiled.strings.join('?')}`)
    .all(...compiled.parameters.map(() => null));

  return result.query;
}

describe('queries made at random', () => {
  it('check, compile and run, and read back as they are written', () => {
    const random = generator(20_261_216);
    const opened = database();

    for (let round = 0; round < 300; round += 1) {
      const text = query(random);
      const checked = prepared(opened, text);

      expect(checked, text).not.toBeNull();

      if (checked) {
        const printed = printQuery(checked, collections);

        expect(parseQuery(printed, collections).query, printed).toEqual(
          checked,
        );
      }
    }
  });

  it('never throw on any words, and run whatever they accept', () => {
    const random = generator(42);
    const opened = database();

    for (let round = 0; round < 2_000; round += 1) {
      const length = 2 + Math.floor(random.next() * 14);
      const text = Array.from({ length }, () => random.pick(pieces)).join(' ');

      expect(() => prepared(opened, text), text).not.toThrow();
    }

    expect(
      opened
        .prepare("SELECT count(*) AS n FROM sqlite_master WHERE type = 'table'")
        .get(),
    ).toEqual({ n: 1 });
  });
});
