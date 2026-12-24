import { expect, it } from 'vite-plus/test';
import { parseQuery } from '../src/parse';
import { queryReadsClock } from '../src/walk';
import { collections } from './fixtures';

function readsClock(text: string) {
  const { query, problem } = parseQuery(text, collections);

  if (!query) {
    throw new Error(problem.message);
  }

  return queryReadsClock(query);
}

it('tells queries that change with the time', () => {
  for (const text of [
    'SELECT title FROM posts WHERE created_at >= CURRENT_DATE',
    "SELECT title FROM posts WHERE created_at >= date('now')",
    'SELECT title FROM posts WHERE created_at >= datetime()',
    "SELECT strftime('%Y') AS year FROM posts",
    "SELECT title FROM posts WHERE id IN (SELECT id FROM posts WHERE created_at > date('now', '-7 days'))",
  ]) {
    expect(readsClock(text), text).toBe(true);
  }

  for (const text of [
    'SELECT title FROM posts',
    'SELECT date(created_at) AS day FROM posts',
    "SELECT strftime('%Y', created_at) AS year FROM posts",
    "SELECT title FROM posts WHERE title = 'now'",
  ]) {
    expect(readsClock(text), text).toBe(false);
  }
});
