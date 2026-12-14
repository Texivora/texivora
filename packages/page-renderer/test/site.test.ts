import { createPageDocument } from '@texivora/kernel';
import { expect, it } from 'vite-plus/test';
import { renderSite } from '../src/index';

function site() {
  const home = createPageDocument();
  home.nodes.push(
    {
      ...home.nodes[0]!,
      id: 'about-link',
      parentId: 'root',
      width: { mode: 'fixed', value: 200 },
      height: { mode: 'fixed', value: 40 },
      action: { type: 'navigate', pageId: 'about' },
    },
    {
      ...home.nodes[0]!,
      id: 'missing-link',
      parentId: 'root',
      width: { mode: 'fixed', value: 200 },
      height: { mode: 'fixed', value: 40 },
      action: { type: 'navigate', pageId: 'deleted' },
    },
  );

  return renderSite({
    name: 'Launch & co',
    description: 'Ship "faster"',
    pages: [
      { id: 'home', name: 'Home', slug: '', document: home },
      {
        id: 'about',
        name: 'About',
        slug: 'about',
        document: createPageDocument(),
      },
    ],
  });
}

it('renders each page, its stylesheet and a not-found page', () => {
  expect(site().map(({ path, contentType }) => [path, contentType])).toEqual([
    ['index.html', 'text/html; charset=utf-8'],
    ['_site/index.css', 'text/css; charset=utf-8'],
    ['about/index.html', 'text/html; charset=utf-8'],
    ['_site/about.css', 'text/css; charset=utf-8'],
    ['404.html', 'text/html; charset=utf-8'],
  ]);
});

it('escapes metadata and links pages by slug', () => {
  const files = site();
  const home = files.find((file) => file.path === 'index.html')!.body;
  const about = files.find((file) => file.path === 'about/index.html')!.body;

  expect(home).toContain('<title>Launch &amp; co</title>');
  expect(home).toContain(
    '<meta name="description" content="Ship &quot;faster&quot;">',
  );
  expect(home).toContain('<link rel="stylesheet" href="/_site/index.css">');
  // Pages adapt to phones, so they lay out at the phone's width.
  expect(home).toContain('<meta name="viewport" content="width=device-width">');
  expect(home).toContain('href="/about/"');
  expect(home.match(/<a /g)).toHaveLength(1);
  expect(about).toContain('<title>About · Launch &amp; co</title>');
});

it('fills the browser window with the page', () => {
  const css = site().find((file) => file.path === '_site/index.css')!.body;
  const root = css.split('\n').find((rule) => rule.startsWith('.e0{'))!;

  expect(root).toContain('width:100%');
  expect(root).toContain('min-height:max(1024px, 100vh)');
  expect(root).not.toMatch(/(^|[;{])height:/);
});
