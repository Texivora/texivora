import {
  type Component,
  createPageDocument,
  currentPageDocument,
  type PageDocument,
  type Variable,
} from '@texivora/kernel';
import { parseQuery, type QueryCollection } from '@texivora/queries';
import { expect, it } from 'vite-plus/test';
import { agentGuide } from '../src/agents/guide';
import {
  elementsWithin,
  outlineDocument,
  variableSource,
} from '../src/agents/outline';

const title = '10000000-0000-4000-8000-000000000001';
const cover = '10000000-0000-4000-8000-000000000002';
const allPosts = '20000000-0000-4000-8000-000000000001';
const card = '30000000-0000-4000-8000-000000000001';
const about = '40000000-0000-4000-8000-000000000001';
const posts: QueryCollection = {
  id: '50000000-0000-4000-8000-000000000001',
  name: 'Posts',
  slug: 'posts',
  fields: [
    { id: title, name: 'Title', type: 'text', required: true },
    { id: cover, name: 'Cover', type: 'image', required: false },
  ],
};
const variable: Variable = {
  id: allPosts,
  name: 'All posts',
  source: {
    type: 'query',
    query: parseQuery('SELECT Title FROM posts LIMIT 3', [posts])
      .query as never,
    inputs: {},
  },
  scope: { project: true, apps: [], pages: [] },
  loading: 'automatic',
};
const hug = { width: { mode: 'hug' }, height: { mode: 'hug' } } as const;
const row = { width: { mode: 'fill' }, height: { mode: 'hug' } } as const;
const layout = {
  direction: 'vertical',
  gap: 0,
  padding: { top: 0, right: 0, bottom: 0, left: 0 },
  align: 'start',
  justify: 'start',
  wrap: false,
} as const;

/** A document that holds these elements, checked as a saved one is. */
function page(...nodes: object[]): PageDocument {
  const empty = createPageDocument();

  return currentPageDocument.parse({
    ...empty,
    nodes: [...empty.nodes, ...nodes],
  });
}

const postCard: Component = {
  id: card,
  name: 'Post card',
  scope: { apps: [about] },
  props: [
    { id: 'title', name: 'Title', kind: 'text', default: 'Title' },
    { id: 'link', name: 'Link', kind: 'link', default: null },
    { id: 'sale', name: 'On sale', kind: 'visibility', default: true },
  ],
  design: page(
    {
      id: 'name',
      parentId: 'root',
      type: 'text',
      variant: 'heading',
      text: 'Title',
      links: { text: ['New: ', { prop: 'title' }] },
      ...hug,
    },
    {
      id: 'badge',
      parentId: 'root',
      type: 'rectangle',
      text: 'Sale',
      layout,
      bind: { visible: 'sale', link: 'link' },
      ...hug,
    },
  ),
};
const names = {
  components: [postCard],
  variables: [variable],
  collections: [posts],
};

/** An outline without its first line, the page itself. */
function linesIn(document: PageDocument, more: object = {}) {
  return outlineDocument(document, { ...names, ...more })
    .split('\n')
    .slice(1);
}

it('outlines a page as the guide shows it', () => {
  const outline = outlineDocument(
    page(
      {
        id: 'intro',
        parentId: 'root',
        name: 'Intro',
        type: 'rectangle',
        text: '',
        layout: {
          ...layout,
          gap: { token: 'tok_space_md' },
          padding: {
            top: { token: 'tok_space_3xl' },
            right: { token: 'tok_space_xl' },
            bottom: { token: 'tok_space_3xl' },
            left: { token: 'tok_space_xl' },
          },
        },
        ...row,
      },
      {
        id: 'title',
        parentId: 'intro',
        type: 'text',
        variant: 'heading',
        text: 'Hello',
        appearance: { textStyle: { token: 'tok_text_heading1' } },
        ...hug,
      },
      {
        id: 'posts',
        parentId: 'intro',
        name: 'Posts',
        type: 'rectangle',
        text: '',
        layout: { ...layout, direction: 'horizontal', columns: 3, gap: 24 },
        list: { variable: allPosts },
        ...row,
      },
      {
        id: 'card',
        parentId: 'posts',
        type: 'component',
        component: card,
        fill: { variable: allPosts, props: { title: { column: title } } },
        ...row,
      },
    ),
    names,
  );

  expect(agentGuide).toContain(outline);
  expect(outline.split('\n')).toHaveLength(5);
});

it('says what elements show, open and change', () => {
  const long = 'word '.repeat(60);

  expect(
    linesIn(
      page(
        {
          id: 'button',
          parentId: 'root',
          type: 'rectangle',
          text: 'Read "more"\nnow',
          layout: {
            ...layout,
            padding: { top: 12, right: 20, bottom: 12, left: 20 },
          },
          action: { type: 'navigate', pageId: about },
          appearance: {
            fill: { token: 'tok_color_primary' },
            radius: 8,
            hover: { opacity: 0.5 },
          },
          overrides: { compact: { width: { mode: 'fill' }, hidden: true } },
          ...hug,
        },
        {
          id: 'text',
          parentId: 'root',
          type: 'text',
          variant: 'paragraph',
          text: long,
          width: { mode: 'relative', percent: 50, max: 640 },
          height: { mode: 'hug' },
          position: {
            mode: 'absolute',
            x: 10,
            y: 20,
            horizontal: 'left',
            vertical: 'top',
          },
        },
        {
          id: 'linked',
          parentId: 'root',
          type: 'text',
          variant: 'paragraph',
          text: 'By us',
          links: {
            text: [
              { variable: allPosts, column: title },
              ' by ',
              {
                words: 'us',
                action: { type: 'openUrl', url: 'https://example.test/' },
              },
            ],
          },
          ...hug,
        },
        {
          id: 'photo',
          parentId: 'root',
          type: 'image',
          alt: '',
          fit: 'cover',
          links: { image: { variable: allPosts, column: cover } },
          width: { mode: 'fixed', value: 300 },
          height: { mode: 'fixed', value: 200 },
        },
      ),
    ),
  ).toEqual([
    `  button stack: width hug, height hug, padding 12 20, says "Read \\"more\\"\\nnow", opens page ${about}, fill tok_color_primary, radius 8, changes on hover, compact changes width, hidden`,
    `  text paragraph: width 50% (max 640), height hug, says ${JSON.stringify(long.slice(0, 80))}… (300 characters), placed at 10, 20 from left, top`,
    '  linked paragraph: width hug, height hug, says "{All posts.Title} by us", "us" opens "https://example.test/"',
    '  photo image: width 300, height 200, shows {All posts.Cover}, alt "", fit cover',
  ]);
});

it('names states, and the props of a component', () => {
  const state = '60000000-0000-4000-8000-000000000001';

  expect(
    linesIn(
      page(
        {
          id: 'list',
          parentId: 'root',
          type: 'component',
          component: card,
          props: { title: 'Hello', sale: false },
          fill: {
            variable: allPosts,
            props: {},
            list: {
              direction: 'horizontal',
              gap: 24,
              columns: 3,
              limit: 6,
              wrap: false,
              scroll: true,
            },
          },
          states: [{ id: state, kind: 'empty', name: 'No posts' }],
          ...row,
        },
        {
          id: 'gone',
          parentId: 'root',
          type: 'component',
          component: about,
          ...row,
        },
      ),
    ),
  ).toEqual([
    '  list copy of "Post card": width fill, height hug, one copy for each row of "All posts" in a grid of 3, at most 6, gap 24, wrap false, scroll, Title = "Hello", On sale = false, has states "No posts"',
    '  gone copy of "a deleted component": width fill, height hug',
  ]);
  expect(linesIn(postCard.design, { props: postCard.props })).toEqual([
    '  name heading: width hug, height hug, says "New: {Title}"',
    '  badge stack: width hug, height hug, says "Sale", link from {Link}, shown by {On sale}',
  ]);
});

it('gives one element with what is inside it, wherever it is stored', () => {
  const document = page(
    { id: 'inner', parentId: 'outer', type: 'circle', ...hug },
    { id: 'other', parentId: 'root', type: 'circle', ...hug },
    {
      id: 'outer',
      parentId: 'root',
      type: 'rectangle',
      text: '',
      layout,
      ...hug,
    },
  );

  expect(elementsWithin(document, 'outer').map(({ id }) => id)).toEqual([
    'outer',
    'inner',
  ]);
  expect(elementsWithin(document, 'root')).toHaveLength(4);
  expect(elementsWithin(document, 'missing')).toEqual([]);
});

it('says where a variable gets its data', () => {
  const address = {
    ...variable,
    source: { type: 'parameter', from: 'path', name: 'slug', sample: 'hello' },
  } as const;

  expect(variableSource(variable, [posts])).toMatch(/^SELECT\s+Title\s+FROM/i);
  expect(variableSource(variable, [])).toBeTypeOf('string');
  expect(
    variableSource({ ...variable, source: { type: 'value', value: 3 } }, []),
  ).toBe('the value 3');
  expect(variableSource(address, [])).toBe(
    'the page address, path parameter slug',
  );
});
