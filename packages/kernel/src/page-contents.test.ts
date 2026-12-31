import { expect, it } from 'vite-plus/test';
import type { Component } from './components';
import { pageContents, withPageContents } from './page-contents';
import { createPageDocument, type PageDocument, type PageNode } from './pages';

const root = createPageDocument().nodes[0]!;
const size = { width: { mode: 'hug' }, height: { mode: 'hug' } };
const image = '7f0c9a52-6d4e-4a5b-9a63-0d8a1b7c2e11';
const other = '1b0e7c52-2f4e-4c5b-8a63-3d8a1b7c2e22';
const hero = { ...root, id: 'hero', parentId: root.id } as PageNode;
const base = { ...size, parentId: 'hero' };
const action = { type: 'openUrl', url: 'https://example.com' };

const card: Component = {
  id: 'card',
  name: 'Card',
  scope: { apps: ['app'] },
  design: createPageDocument(),
  props: [
    { id: 'title', name: 'Title', kind: 'text', default: 'Untitled' },
    { id: 'price', name: 'Price', kind: 'text', default: '' },
    { id: 'isNew', name: 'New', kind: 'visibility', default: true },
  ],
};
const page = {
  ...createPageDocument(),
  nodes: [
    root,
    hero,
    { ...base, id: 'title', type: 'text', variant: 'heading', text: 'Bread' },
    {
      ...base,
      id: 'linked',
      type: 'text',
      variant: 'paragraph',
      text: 'See our menu.',
      links: { text: ['See ', { words: 'our menu', action }, '.'] },
    },
    {
      ...base,
      id: 'dated',
      type: 'text',
      variant: 'paragraph',
      text: '',
      links: { text: ['From ', { variable: 'posts', column: 'date' }] },
    },
    {
      ...base,
      id: 'photo',
      type: 'image',
      assetId: image,
      alt: '',
      fit: 'fill',
    },
    {
      ...base,
      id: 'copy',
      type: 'component',
      component: 'card',
      fill: { variable: 'posts', props: { price: 'price' } },
    },
    {
      ...base,
      id: 'secret',
      type: 'text',
      variant: 'paragraph',
      text: 'Not yet',
      hidden: true,
    },
  ],
} as PageDocument;

it('finds what a page itself says and shows', () => {
  const section = { id: 'hero', name: 'Bread' };

  expect(pageContents(page, [card])).toEqual([
    {
      id: 'title',
      kind: 'text',
      label: 'Heading',
      section,
      pieces: [{ kind: 'words', words: 'Bread' }],
    },
    {
      id: 'linked',
      kind: 'text',
      label: 'Text',
      section,
      pieces: [
        { kind: 'words', words: 'See ' },
        { kind: 'link', words: 'our menu' },
        { kind: 'words', words: '.' },
      ],
    },
    {
      id: 'dated',
      kind: 'text',
      label: 'Text',
      section,
      pieces: [
        { kind: 'words', words: 'From ' },
        { kind: 'value', words: '' },
      ],
    },
    {
      id: 'photo',
      kind: 'image',
      label: 'Image',
      section,
      assetId: image,
      alt: '',
    },
    {
      id: 'copy/title',
      kind: 'text',
      label: 'Card: Title',
      section,
      pieces: [{ kind: 'words', words: 'Untitled' }],
    },
  ]);
});

it('changes the words and images, and nothing else', () => {
  const after = withPageContents(
    page,
    [card],
    [
      { kind: 'text', id: 'linked', words: ['Read ', 'the menu', ''] },
      { kind: 'text', id: 'dated', words: ['Since ', 'ignored'] },
      { kind: 'image', id: 'photo', assetId: other, alt: 'A loaf' },
      { kind: 'text', id: 'copy/title', words: ['Rye'] },
    ],
  )!;
  const changed = after.nodes.filter(
    (node, index) => node !== page.nodes[index],
  );

  expect(changed).toEqual([
    {
      ...page.nodes[3],
      text: 'Read the menu',
      links: { text: ['Read ', { words: 'the menu', action }] },
    },
    {
      ...page.nodes[4],
      links: { text: ['Since ', { variable: 'posts', column: 'date' }] },
    },
    { ...page.nodes[5], assetId: other, alt: 'A loaf' },
    { ...page.nodes[6], props: { title: 'Rye' } },
  ]);
});

it.each([
  ['is not there', { kind: 'text', id: 'gone', words: ['x'] }],
  ['nobody sees', { kind: 'text', id: 'secret', words: ['x'] }],
  ['comes from data', { kind: 'text', id: 'copy/price', words: ['x'] }],
  ['is no text', { kind: 'text', id: 'copy/isNew', words: ['x'] }],
  ['is an image', { kind: 'text', id: 'photo', words: ['x'] }],
  ['has other pieces', { kind: 'text', id: 'linked', words: ['x'] }],
  ['is a link', { kind: 'text', id: 'linked', words: ['See ', ' ', '.'] }],
] as const)('refuses to write over something that %s', (_, change) => {
  expect(
    withPageContents(page, [card], [{ ...change, words: [...change.words] }]),
  ).toBeUndefined();
});
