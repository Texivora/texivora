import { describe, expect, it } from 'vite-plus/test';
import {
  addPageToScope,
  createVariable,
  createVariablesDocument,
  duplicateForPage,
  freeVariableName,
  keepScopesWithin,
  pageVariables,
  type Variable,
  type VariableScope,
  type VariablesDocument,
  variableKey,
  variableReaches,
  variablesDocument,
} from './variables';

const app = '00000000-0000-4000-8000-000000000001';
const otherApp = '00000000-0000-4000-8000-000000000002';
const page = '00000000-0000-4000-8000-0000000000a1';
const otherPage = '00000000-0000-4000-8000-0000000000a2';
const laterPage = '00000000-0000-4000-8000-0000000000a3';

function scoped(name: string, scope: Partial<VariableScope>): Variable {
  return {
    id: crypto.randomUUID(),
    name,
    source: { type: 'value', value: name },
    scope: { project: false, apps: [], pages: [], ...scope },
    loading: 'automatic',
  };
}

function documentOf(...variables: Variable[]): VariablesDocument {
  return { ...createVariablesDocument(), variables };
}

describe('variable scope', () => {
  it('reaches its pages, every page of its apps and the whole project', () => {
    expect(
      variableReaches(scoped('own', { pages: [page] }), {
        id: page,
        partId: otherApp,
      }),
    ).toBe(true);
    expect(
      variableReaches(scoped('own', { pages: [page] }), {
        id: otherPage,
        partId: app,
      }),
    ).toBe(false);
    expect(
      variableReaches(scoped('everywhere', { project: true }), {
        id: otherPage,
        partId: otherApp,
      }),
    ).toBe(true);
  });

  it('covers a page added to an app in its scope later', () => {
    expect(
      variableReaches(scoped('posts', { apps: [app] }), {
        id: laterPage,
        partId: app,
      }),
    ).toBe(true);
  });

  it('lists the page’s own variables first, then its app’s, then the project’s', () => {
    const document = documentOf(
      scoped('site', { project: true }),
      scoped('elsewhere', { pages: [otherPage] }),
      scoped('blog', { apps: [app] }),
      scoped('post', { pages: [page] }),
    );

    expect(
      pageVariables(document, { id: page, partId: app }).map(
        (item) => item.name,
      ),
    ).toEqual(['post', 'blog', 'site']);
  });

  it('adds a page to a variable’s scope once', () => {
    const item = scoped('posts', { pages: [otherPage] });
    const document = addPageToScope(
      addPageToScope(documentOf(item), item.id, page),
      item.id,
      page,
    );

    expect(document.variables[0]?.scope.pages).toEqual([otherPage, page]);
    expect(
      variableReaches(document.variables[0]!, { id: page, partId: app }),
    ).toBe(true);
  });

  it('duplicates a variable for one page under a name of its own', () => {
    const item = scoped('posts', { apps: [app] });
    const { document, id } = duplicateForPage(documentOf(item), item.id, page);
    const copy = document.variables.find((entry) => entry.id === id)!;

    expect(document.variables).toHaveLength(2);
    expect(copy.name).toBe('posts 2');
    expect(copy.source).toEqual(item.source);
    expect(copy.scope).toEqual({ project: false, apps: [], pages: [page] });
    expect(variablesDocument.safeParse(document).success).toBe(true);
  });

  it('starts a new variable on the page it was made on', () => {
    const document = documentOf(scoped('posts', { project: true }));
    const item = createVariable(
      document,
      'posts',
      { type: 'parameter', from: 'path', name: 'slug', sample: 'hello' },
      page,
    );

    expect(item.name).toBe('posts 2');
    expect(item.scope).toEqual({ project: false, apps: [], pages: [page] });
    expect(item.loading).toBe('automatic');
  });

  it('keeps only the project’s own apps and pages in scopes', () => {
    const document = keepScopesWithin(
      documentOf(
        scoped('posts', { apps: [app, otherApp], pages: [page, otherPage] }),
      ),
      new Set([app]),
      new Set([otherPage]),
    );

    expect(document.variables[0]?.scope).toEqual({
      project: false,
      apps: [app],
      pages: [otherPage],
    });
  });
});

describe('variable names', () => {
  it('are unique in the project, ignoring case', () => {
    const result = variablesDocument.safeParse(
      documentOf(scoped('posts', {}), scoped('Posts', {})),
    );

    expect(result.success).toBe(false);
  });

  it('find the next free name', () => {
    const document = documentOf(scoped('posts', {}), scoped('posts_2', {}));

    expect(freeVariableName(document, 'Posts')).toBe('Posts 3');
    expect(freeVariableName(document, 'authors')).toBe('authors');
  });

  it('are words that start with a letter', () => {
    for (const name of ['1posts', 'posts.title', '', '   ', 'a'.repeat(41)]) {
      expect(
        variablesDocument.safeParse(documentOf(scoped(name, {}))).success,
      ).toBe(false);
    }

    for (const name of ['recent_posts2', 'All posts', 'Café menu', 'to-do']) {
      expect(
        variablesDocument.safeParse(documentOf(scoped(name, {}))).success,
      ).toBe(true);
    }
  });

  it('give each name a typed key that no two variables share', () => {
    expect(variableKey('All posts')).toBe('all_posts');
    expect(variableKey(' To-do  list ')).toBe('to_do_list');
    expect(
      variablesDocument.safeParse(
        documentOf(scoped('All posts', {}), scoped('all_posts', {})),
      ).success,
    ).toBe(false);
    expect(
      freeVariableName(documentOf(scoped('All posts', {})), 'all posts'),
    ).toBe('all posts 2');
  });
});

describe('variables document', () => {
  it('rejects two variables with one ID', () => {
    const item = scoped('posts', {});

    expect(
      variablesDocument.safeParse(documentOf(item, { ...item, name: 'other' }))
        .success,
    ).toBe(false);
  });

  it('stores a query with its inputs', () => {
    const result = variablesDocument.safeParse(
      documentOf({
        ...scoped('post', { pages: [page] }),
        source: {
          type: 'query',
          query: { from: { collection: app } },
          inputs: {
            slug: { type: 'path', name: 'slug', sample: 'hello' },
            limit: { type: 'value', value: 5 },
          },
        },
      }),
    );

    expect(result.success).toBe(true);
  });
});
