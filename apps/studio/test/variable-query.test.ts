import type { Variable } from '@texivora/kernel';
import {
  describeQuery,
  parseQuery,
  type QueryCollection,
  readStoredQuery,
} from '@texivora/queries';
import { expect, it, vi } from 'vite-plus/test';
import { variableSql } from '../src/routes/_studio/projects/-utils/variables';

vi.mock('../src/server/functions', () => ({ getVariables: vi.fn() }));

const posts: QueryCollection = {
  id: '00000000-0000-4000-8000-000000000001',
  name: 'Posts',
  slug: 'posts',
  fields: [
    {
      id: '00000000-0000-4000-8000-000000000011',
      name: 'Title',
      type: 'text',
      required: false,
    },
  ],
};

it('opens a pinned wildcard with its filters, inputs and order after a field is added', () => {
  const original = parseQuery(
    'SELECT * FROM posts WHERE Title = :name ORDER BY Title',
    [posts],
  );
  const variable: Variable = {
    id: crypto.randomUUID(),
    name: 'posts',
    scope: { project: true, apps: [], pages: [] },
    loading: 'automatic',
    source: {
      type: 'query',
      query: JSON.parse(JSON.stringify(original.query)),
      inputs: {},
    },
  };
  const grown = [
    {
      ...posts,
      fields: [
        ...posts.fields,
        {
          id: '00000000-0000-4000-8000-000000000012',
          name: 'Summary',
          type: 'text' as const,
          required: false,
        },
      ],
    },
  ];
  const sql = variableSql(variable, grown);
  const reopened = parseQuery(sql, grown);

  expect(reopened.problem).toBeNull();
  expect(sql).toContain('WHERE Title = :name');
  expect(sql).toContain('ORDER BY');
  expect(
    describeQuery(reopened.query!, grown).columns.map((column) => column.key),
  ).toEqual(
    describeQuery(original.query!, [posts]).columns.map((column) => column.key),
  );
  expect(
    describeQuery(reopened.query!, grown).parameters.map(
      (parameter) => parameter.name,
    ),
  ).toEqual(['name']);
  // The server reads the same query as the one Studio shows.
  expect(
    readStoredQuery(
      variable.source.type === 'query' ? variable.source.query : null,
      grown,
    ).query,
  ).toEqual(reopened.query);

  const broken = variableSql(variable, [{ ...posts, fields: [] }]);
  expect(broken).toContain(posts.fields[0]!.id);
  expect(parseQuery(broken, [{ ...posts, fields: [] }]).problem).not.toBeNull();
});
