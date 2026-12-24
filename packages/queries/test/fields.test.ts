import { expect, it } from 'vite-plus/test';
import { queryNeedsField } from '../src/fields';
import { parseQuery } from '../src/parse';
import { collections, ids } from './fixtures';

function needsPrice(text: string, ...shown: string[]) {
  const { query, problem } = parseQuery(text, collections);

  if (!query) {
    throw new Error(problem.message);
  }

  return queryNeedsField(query, collections, ids.price, new Set(shown));
}

it('tells which queries need a field for what is shown', () => {
  for (const [text, ...shown] of [
    ['SELECT * FROM posts', ids.price],
    ['SELECT title, price * 2 AS double FROM posts', 'double'],
    ['SELECT title FROM posts WHERE price > 5', ids.title],
    ['SELECT title, price FROM posts ORDER BY 2', ids.title],
    ['SELECT DISTINCT title, price FROM posts', ids.title],
    // The highest price chooses whose title it is.
    ['SELECT title, MAX(price) AS highest FROM posts', ids.title],
    ['SELECT t.price FROM (SELECT * FROM posts) AS t', ids.price],
    [
      'SELECT t.title FROM (SELECT * FROM posts ORDER BY price LIMIT 3) AS t',
      ids.title,
    ],
    [
      'SELECT title FROM posts WHERE id IN (SELECT id FROM posts WHERE price > 5)',
      ids.title,
    ],
  ] as const) {
    expect(needsPrice(text, ...shown), text).toBe(true);
  }

  expect(needsPrice('SELECT * FROM posts', ids.title)).toBe(false);
  expect(
    needsPrice('SELECT t.title FROM (SELECT * FROM posts) AS t', ids.title),
  ).toBe(false);
  expect(needsPrice('SELECT title, price FROM posts ORDER BY 1')).toBe(false);
});
