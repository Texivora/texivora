import {
  createPageDocument,
  elementImageAddress,
  elementPageAddress,
  type PageDocument,
  type PluginNode,
  pluginElementKey,
  starterTheme,
} from '@texivora/kernel';
import { expect, it } from 'vite-plus/test';
import { renderPage } from '../src/index';

function badge(id: string, change: Partial<PluginNode> = {}): PluginNode {
  return {
    id,
    parentId: 'root',
    type: 'plugin',
    plugin: { name: 'Badge', author: 'Someone' },
    props: { text: 'New' },
    width: { mode: 'hug' },
    height: { mode: 'hug' },
    ...change,
  };
}

it('draws what plugins put on a page, in the colors of its theme', () => {
  const node = badge('one', {
    action: { type: 'openUrl', url: 'https://example.com' },
  });
  const document: PageDocument = {
    ...createPageDocument(),
    nodes: [...createPageDocument().nodes, node, badge('two')],
  };
  const { html, css } = renderPage(document, {
    theme: starterTheme(),
    elements: new Map([
      [
        pluginElementKey(node),
        {
          html: '<span class="part-a">A &amp; B</span>',
          styles: ['.part-a{x:y}'],
        },
      ],
    ]),
  });

  expect(html.match(/<span class="part-a">/g)).toHaveLength(2);
  expect(html).toContain('aria-label="A &amp; B"');
  expect(css.match(/\.part-a\{/g)).toHaveLength(1);
  expect(css).toMatch(/--primary:var\(--/);
  // A page without them has none of this.
  expect(renderPage(createPageDocument()).css).not.toContain('.plugin');
});

it('shows the images of an element from where the page has them', () => {
  const [kept, gone] = [crypto.randomUUID(), crypto.randomUUID()];
  const node = badge('one');
  const { html } = renderPage(
    {
      ...createPageDocument(),
      nodes: [...createPageDocument().nodes, node],
    },
    {
      elements: new Map([
        [
          pluginElementKey(node),
          {
            html: `<img alt="" src="${elementImageAddress(kept)}" loading="lazy"><img src="${elementImageAddress(gone)}"><b>New</b>`,
            styles: [],
          },
        ],
      ]),
      imageSrc: (id) => (id === kept ? '/images/a.png?x&y' : undefined),
    },
  );

  expect(html).toContain(
    '<img alt="" src="/images/a.png?x&amp;y" loading="lazy"><b>New</b>',
  );
});

it('opens the pages of an element where the site has them', () => {
  const [kept, gone] = [crypto.randomUUID(), crypto.randomUUID()];
  const address = elementPageAddress(kept, 'a b');
  const other = `<a href="https://example.com${address}">https://example.com${address}</a>`;
  const node = badge('one');
  const { html } = renderPage(
    {
      ...createPageDocument(),
      nodes: [...createPageDocument().nodes, node],
    },
    {
      elements: new Map([
        [
          pluginElementKey(node),
          {
            html: `<a class="x" href="${address}">${address}</a><a href="${elementPageAddress(gone)}">Gone</a>${other}`,
            styles: [],
          },
        ],
      ]),
      pageHref: (id, item) => (id === kept ? `/posts/${item}?x&y` : undefined),
    },
  );

  expect(html).toContain(
    `<a class="x" href="/posts/a b?x&amp;y">/posts/a b?x&amp;y</a><a>Gone</a>${other}`,
  );
});
