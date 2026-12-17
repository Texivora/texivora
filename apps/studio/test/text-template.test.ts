import type { Variable } from '@texivora/kernel';
import { describe, expect, it } from 'vite-plus/test';
import {
  readTemplate,
  writeTemplate,
} from '../src/routes/_studio/projects/-utils/text-template';
import type { LinkableVariable } from '../src/routes/_studio/projects/-utils/variables';

const variable: Variable = {
  id: '4eec3e0c-6261-416f-9533-0700c11041a5',
  name: 'posts',
  source: { type: 'value', value: '' },
  scope: { project: true, apps: [], pages: [] },
  loading: 'automatic',
};
const available: LinkableVariable[] = [
  {
    variable,
    shape: 'one',
    columns: [{ key: 'title-id', name: 'Title', type: 'text', field: null }],
  },
];

describe('named text values', () => {
  it('keeps joined columns with duplicate display names distinct', () => {
    const variables = [
      {
        ...available[0]!,
        columns: [
          ...available[0]!.columns,
          {
            key: 'joined-title-id',
            name: 'Title',
            type: 'text' as const,
            field: null,
          },
        ],
      },
    ];
    const link = { variable: variable.id, column: 'joined-title-id' };
    const token = writeTemplate([link], variables);

    expect(token).toBe('{posts.joined-title-id}');
    expect(readTemplate(token, variables)).toEqual({ template: [link] });
    expect(readTemplate('{posts.Title}', variables).error).toContain(
      'Unknown value',
    );
  });
  it('stores IDs while showing names and preserves formatting through word edits', () => {
    const link = {
      variable: variable.id,
      column: 'title-id',
      display: { truncate: 20 },
    };
    expect(writeTemplate(['Hello ', link], available)).toBe(
      'Hello {posts.Title}',
    );
    expect(readTemplate('Welcome {posts.Title}!', available, [link])).toEqual({
      template: ['Welcome ', link, '!'],
    });
    expect(
      writeTemplate(
        [link],
        [{ ...available[0]!, variable: { ...variable, name: 'articles' } }],
      ),
    ).toBe('{articles.Title}');
  });

  it('reports unknown placeholders and retains existing broken references', () => {
    expect(readTemplate('{other.Title}', available).error).toContain(
      'Unknown value',
    );
    const link = { variable: variable.id, column: 'retired-field' };
    const text = writeTemplate([link], []);
    expect(readTemplate(text, [], [link])).toEqual({ template: [link] });
  });

  it('keeps each occurrence’s own formatting', () => {
    const first = {
      variable: variable.id,
      column: 'title-id',
      display: { truncate: 10 },
    };
    const second = { ...first, display: { truncate: 20 } };
    expect(
      readTemplate('{posts.Title} and {posts.Title}', available, [
        first,
        ' and ',
        second,
      ]),
    ).toEqual({ template: [first, ' and ', second] });
  });
});
