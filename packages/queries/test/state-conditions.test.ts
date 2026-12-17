import { evaluateCondition } from '@texivora/kernel';
import { describe, expect, it } from 'vite-plus/test';
import { parseStateCondition } from '../src/parse';
import {
  printStateCondition,
  stateConditionVariables,
} from '../src/state-conditions';

const id = '00000000-0000-4000-8000-000000000001';
const variables = stateConditionVariables([
  {
    id,
    name: 'posts',
    columns: [
      { key: 'status-id', name: 'Status' },
      { key: 'due-id', name: 'Due' },
    ],
  },
]);

describe('state conditions', () => {
  it('keeps stable IDs, SQL grouping and current names without querying data', () => {
    const parsed = parseStateCondition(
      "posts.Status = 'archived' AND posts.Due < date('now')",
      variables,
    );
    expect(parsed.problem).toBeNull();
    expect(parsed.condition).not.toBeNull();
    expect(
      evaluateCondition(
        parsed.condition!,
        (_variable, column) =>
          column === 'status-id' ? 'archived' : '2020-01-01',
        new Date('2026-12-16'),
      ),
    ).toBe(true);
    const renamed = [
      {
        ...variables[0]!,
        slug: 'articles',
        fields: variables[0]!.fields.map((field) =>
          field.id === 'status-id' ? { ...field, name: 'State' } : field,
        ),
      },
    ];
    const sql = printStateCondition(parsed.condition!, renamed);
    expect(sql).toContain('articles.State');
    expect(parseStateCondition(sql, renamed).condition).toEqual(
      parsed.condition,
    );
  });

  it('refuses unknown scope, functions, parameters, subqueries, clauses and writes', () => {
    for (const sql of [
      "other.Status = 'archived'",
      'posts.Secret = 1',
      'load_extension(posts.Status)',
      'posts.Status = :value',
      '(SELECT Status FROM posts) = 1',
      '1); DELETE FROM posts; --',
      '1) ORDER BY 1 --',
      'count(posts.Status) > 0',
    ]) {
      expect(parseStateCondition(sql, variables).condition, sql).toBeNull();
    }
  });

  it('accepts null checks and refuses overlong or deeply nested expressions', () => {
    const parsed = parseStateCondition('posts.Status IS NULL', variables);
    expect(parsed.problem).toBeNull();
    expect(evaluateCondition(parsed.condition!, () => null)).toBe(true);
    expect(
      parseStateCondition('x'.repeat(4001), variables).condition,
    ).toBeNull();
    expect(
      parseStateCondition(
        `${'NOT ('.repeat(20)}true${')'.repeat(20)}`,
        variables,
      ).condition,
    ).toBeNull();
  });
});
