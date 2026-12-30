import { createPageDocument, type PageNode } from '@texivora/kernel';
import { expect, it } from 'vite-plus/test';
import {
  drawnElements,
  elementProblems,
  includedElements,
} from '../src/services/page-elements';

const badge = {
  id: 'badge',
  parentId: 'root',
  type: 'plugin',
  plugin: { name: 'Badge', author: 'Texivora' },
  props: { text: 'New', look: 'soft' },
  width: { mode: 'hug' },
  height: { mode: 'hug' },
} as const satisfies PageNode;

function pageWith(change: object) {
  const document = createPageDocument();

  return {
    ...document,
    nodes: [...document.nodes, { ...badge, ...change } as PageNode],
  };
}

it('can draw everything that plugins bring as it starts', () => {
  expect(includedElements.length).toBeGreaterThan(0);

  for (const { starts } of includedElements) {
    expect(elementProblems(pageWith(starts))).toEqual([]);
  }
});

it('draws an element without letting its values add HTML', () => {
  const text = '<img src=x onerror="alert(1)">';
  const [drawing] = drawnElements([
    pageWith({ props: { ...badge.props, text }, css: { root: 'color: red;' } }),
  ]).values();

  expect(drawing!.html).toContain('&lt;img src=x onerror=&quot;');
  expect(drawing!.html).not.toContain('<img');
  expect(drawing!.styles.join()).toContain('color:red');
});

it.each([
  ['a plugin that is not there', { plugin: { name: 'X', author: 'Y' } }],
  [
    'a value that it does not have',
    { props: { ...badge.props, onClick: 'x' } },
  ],
  ['a value that it refuses', { props: { text: 'New', look: 'huge' } }],
  ['a part that it does not have', { css: { other: 'color: red;' } }],
  ['CSS that loads files', { css: { root: 'background: url(//x.test);' } }],
  ['CSS for the rest of the page', { css: { root: '} body { color: red' } }],
])('refuses %s, unless the page had it before', (_, change) => {
  const page = pageWith(change);

  expect(elementProblems(page)).toHaveLength(1);
  expect(elementProblems(page, page)).toEqual([]);
  expect(
    elementProblems(pageWith({ ...change, id: 'copy' }), page),
  ).toHaveLength(1);
  expect(drawnElements([page]).size).toBe(0);
});
