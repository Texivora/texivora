import {
  createPageDocument,
  emptyLayout,
  rolePageDocument,
  starterTheme,
} from '@texivora/kernel';
import { expect, it } from 'vite-plus/test';
import { renderPageAlone, renderSite } from '../src/index';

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
    ['_site/_not-found.css', 'text/css; charset=utf-8'],
    ['500.html', 'text/html; charset=utf-8'],
    ['_site/_error.css', 'text/css; charset=utf-8'],
  ]);
});

it('renders a page that needs nothing from anywhere else', () => {
  const document = createPageDocument();
  document.nodes.push({
    id: 'photo',
    parentId: 'root',
    type: 'image',
    assetId: '10000000-0000-4000-8000-000000000001',
    alt: '',
    fit: 'cover',
    width: { mode: 'fill' },
    height: { mode: 'hug' },
  });
  const html = renderPageAlone({
    name: 'Launch',
    description: '',
    theme: starterTheme(),
    page: { id: 'home', name: 'Home', slug: '', document },
    images: new Map([['10000000-0000-4000-8000-000000000001', '#photo']]),
  });

  expect(html).not.toContain('<link');
  expect(html).toContain('--tx-color-tok_color_primary:');
  expect(html).toContain('src="#photo"');
});

it('serves an app’s own Not found page, or the default when it is missing', () => {
  const home = { id: 'home', name: 'Home', slug: '' };
  const own = rolePageDocument('notFound', 'home');
  own.nodes = own.nodes.map((node) =>
    node.id === 'heading' ? { ...node, text: 'Lost?' } : node,
  ) as typeof own.nodes;
  const page = (missing: boolean) =>
    renderSite({
      name: 'Launch',
      description: '',
      pages: [
        { ...home, document: createPageDocument() },
        {
          id: 'lost',
          name: 'Not found',
          slug: '_not-found',
          document: own,
          missing,
        },
      ],
    }).find((file) => file.path === '404.html')!.body;

  expect(page(false)).toContain('Lost?');
  expect(page(false)).toContain('href="/"');
  expect(page(true)).toContain('This page may have moved');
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
  // Its frame is 1024 pixels tall, but only its content can make it scroll.
  expect(root).toMatch(/min-height:max\(\d{1,3}px, 100dvh\)/);
  expect(root).not.toMatch(/(^|[;{])height:/);
});

it('leaves out of the page’s height what scrolls inside an element', () => {
  const page = createPageDocument();
  const root = page.nodes[0]!;
  page.nodes.push(
    {
      type: 'rectangle',
      text: '',
      width: { mode: 'fill' },
      id: 'frame',
      parentId: 'root',
      height: { mode: 'fixed', value: 200 },
      layout: { ...emptyLayout, scroll: true },
    },
    {
      ...root,
      id: 'long',
      parentId: 'frame',
      height: { mode: 'fixed', value: 1400 },
    },
  );
  const css = renderSite({
    name: 'Frame',
    description: '',
    pages: [{ id: 'home', name: 'Home', slug: '', document: page }],
  }).find((file) => file.path === '_site/index.css')!.body;

  expect(css).toContain('min-height:max(200px, 100dvh)');
});

it('grows a page past the window for what is placed below it', () => {
  const page = createPageDocument();
  page.nodes.push({
    ...page.nodes[0]!,
    id: 'footer',
    parentId: 'root',
    width: { mode: 'fixed', value: 200 },
    height: { mode: 'fixed', value: 40 },
    position: {
      mode: 'absolute',
      x: 0,
      y: 1500,
      horizontal: 'left',
      vertical: 'top',
    },
  });
  const css = renderSite({
    name: 'Tall',
    description: '',
    pages: [{ id: 'home', name: 'Home', slug: '', document: page }],
  }).find((file) => file.path === '_site/index.css')!.body;

  expect(css).toContain('min-height:max(1540px, 100dvh)');
});

it('shows library images from their published paths, with their alt text', () => {
  const page = createPageDocument();
  const shown = crypto.randomUUID();
  const missing = crypto.randomUUID();
  const image = (id: string, assetId: string) => ({
    id,
    parentId: 'root',
    type: 'image' as const,
    assetId,
    alt: 'Our "team" <3',
    fit: 'contain' as const,
    width: { mode: 'fixed' as const, value: 300 },
    height: { mode: 'fixed' as const, value: 200 },
    appearance: { radius: 12 },
  });
  page.nodes.push(image('photo', shown), image('gone', missing));

  const files = renderSite({
    name: 'Gallery',
    description: '',
    pages: [{ id: 'home', name: 'Home', slug: '', document: page }],
    images: [{ assetId: shown, contentType: 'image/webp' }],
  });
  const html = files.find((file) => file.path === 'index.html')!.body;
  const css = files.find((file) => file.path === '_site/index.css')!.body;

  expect(html).toContain(
    `<img class="i1" src="/_site/images/${shown}.webp" alt="Our &quot;team&quot; &lt;3" loading="lazy" decoding="async">`,
  );
  // An image the release does not publish keeps its box and shows nothing.
  expect(html.match(/<img /g)).toHaveLength(1);
  expect(html).toContain('<div class="e2 image">');
  expect(css).toContain(
    '.i1{display:block;width:100%;height:100%;object-fit:contain}',
  );
  expect(css).toContain('.image{overflow:hidden}');
  expect(css).toMatch(/\.e1\{[^}]*border-radius:12px/);
  expect(css).not.toMatch(/\.e1\{[^}]*background-color/);
});

it('draws icons into the page, named only when they mean something', () => {
  const page = createPageDocument();
  const pack = crypto.randomUUID();
  const icon = (id: string, name: string, label: string) => ({
    id,
    parentId: 'root',
    type: 'icon' as const,
    icon: { pack, name },
    label,
    width: { mode: 'fixed' as const, value: 24 },
    height: { mode: 'fixed' as const, value: 24 },
  });
  page.nodes.push(
    icon('named', 'star', 'A "star" <3'),
    icon('plain', 'star', ''),
    {
      ...icon('linked', 'star', 'Favorites'),
      action: { type: 'openUrl', url: 'https://example.com' },
    },
  );

  const html = renderSite({
    name: 'Icons',
    description: '',
    pages: [{ id: 'home', name: 'Home', slug: '', document: page }],
    icons: new Map([
      [`${pack}/star`, { body: '<path d="M0 0h24"/>', width: 24, height: 24 }],
    ]),
  }).find((file) => file.path === 'index.html')!.body;

  expect(html).toContain(
    '<svg class="icon" viewBox="0 0 24 24" role="img" aria-label="A &quot;star&quot; &lt;3"><path d="M0 0h24"/></svg>',
  );
  // The link says what its icon means, so the icon does not repeat it.
  expect(html.match(/<svg [^>]*aria-hidden="true"/g)).toHaveLength(2);
  expect(html).toMatch(/<a [^>]*aria-label="Favorites"/);
});

it('renders a page drawn with data in its states, under a stylesheet of its own', () => {
  const page = createPageDocument();
  const row = (id: string) => ({
    ...page.nodes[0]!,
    id,
    parentId: 'root',
    stateOverrides: { sold: { hidden: true } },
  });
  page.nodes.push(row('first'), row('second'), row('third'));
  const states = {
    active: new Map([
      ['third', { id: 'sold', kind: 'custom' as const, designed: true }],
    ]),
    fallback: null,
  };
  const files = renderSite({
    name: 'Shop',
    description: '',
    pages: [
      { id: 'home', name: 'Home', slug: '', document: page, states },
      { id: 'gone', name: 'Gone', slug: 'gone', document: page, missing: true },
    ],
  });
  const sheet = files.find((file) => file.path.endsWith('.css'))!;

  expect(files.map((file) => file.path)).toEqual([
    'index.html',
    sheet.path,
    '404.html',
    '_site/_not-found.css',
    '500.html',
    '_site/_error.css',
  ]);
  expect(sheet.path).toMatch(/^_site\/index\.[0-9a-f]{16}\.css$/);
  expect(files[0]!.body).toContain(`href="/${sheet.path}"`);
  // Rows that look the same share their rules; the hidden one has its own.
  expect(sheet.body).toContain('.e1,.e2{');
  expect(sheet.body).toMatch(/\.e3\{[^}]*display:none/);
});

it('keeps pages below one address apart, and a page before an item', () => {
  const document = createPageDocument();
  const files = renderSite({
    name: 'Shop',
    description: '',
    pages: [
      { id: 'home', name: 'Home', slug: '', document },
      { id: 'notes', name: 'Notes', slug: 'work/notes', document },
      { id: 'talks', name: 'Talks', slug: 'work/talks', document },
      {
        id: 'work',
        name: 'Work',
        slug: 'work/talks',
        item: 'talks',
        title: 'An item',
        document,
      },
    ],
  });
  const paths = files.map((file) => file.path);

  expect(new Set(paths).size).toBe(paths.length);
  expect(paths).toContain('_site/work_notes.css');
  expect(
    files.find((file) => file.path === 'work/talks/index.html')?.body,
  ).toContain('<title>Talks · Shop</title>');
});
