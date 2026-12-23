import {
  type ProjectTheme,
  projectTheme,
  starterTheme,
} from '@texivora/kernel';
import { expect, it } from 'vite-plus/test';
import { applyImport, suggestMatches } from '../src/index';
import {
  findStylesheets,
  readImports,
  readWebsite,
  wrapStyles,
} from '../src/website';

const page = `<!doctype html>
<html><head>
  <link rel="stylesheet" href="/site.css">
  <link rel="stylesheet" href="print.css" media="print">
  <link rel="icon" href="/icon.png">
  <style>.plain { color: red }</style>
</head><body>
  <header class="banner"><h2 class="banner-title">Now with more</h2></header>
  <div class="site">
    <button class="search">Search</button>
    <h1>Bread, slowly</h1>
    <h2>Every morning</h2>
    <p class="lead">An opening line that is larger than the rest of the page.</p>
    <p>Flour, water, salt and a night of waiting, which is most of the work and all of the taste. ${'More of it. '.repeat(20)}</p>
    <small>Since 1998</small>
    <i class="card-badge">1</i><i class="card-badge">2</i>
    <article class="card">Rye</article>
    <a class="btn btn-primary">Order</a>
  </div>
</body></html>`;
const styles = `
  :root { --ink: #221100; --paper: #fffaf0 }
  .site { background: var(--paper); color: var(--ink); font: 400 17px/1.6 Georgia, serif }
  .dark .site { --ink: #fdf6e3; --paper: #1a1208 }
  .banner { background: #111111; color: #ffffff }
  .search { background: #eeeeee; color: #333333 }
  .lead { font-size: 22px }
  h1 { font-size: 3rem; letter-spacing: -0.02em }
  h2 { font-size: 2rem }
  .banner-title { font-size: 5rem }
  small { color: #7a6a5a }
  .card { background: #ffffff; border: 1px solid #e5d9c3; border-radius: 16px }
  .card-badge { border-radius: 9999px }
  .dark .card { background: #2a2015 }
  .btn { border-radius: .5rem }
  .btn-primary { background-color: #b91c1c; color: white }
  .btn-primary:hover { background-color: #000000 }
`;

function color(theme: ProjectTheme, role: string) {
  const token = theme.colors.find((item) => item.role === role);

  return token && [token.light, token.dark];
}

it('reads what a page is drawn with into the right roles, light and dark', () => {
  const imported = readWebsite(page, styles)!;
  const theme = applyImport(starterTheme(), imported, {
    matches: suggestMatches(starterTheme(), imported),
    addRest: false,
    useScheme: true,
    newId: (prefix) => `tok_${prefix}_new`,
  });

  expect(projectTheme.safeParse(theme).error).toBeUndefined();
  expect(color(theme, 'background')).toEqual(['#fffaf0', '#1a1208']);
  expect(color(theme, 'text')).toEqual(['#221100', '#fdf6e3']);
  expect(color(theme, 'surface')).toEqual(['#ffffff', '#2a2015']);
  expect(color(theme, 'primary')).toEqual(['#b91c1c', '#b91c1c']);
  expect(color(theme, 'onPrimary')).toEqual(['#ffffff', '#ffffff']);
  expect(theme.radii.find((token) => token.role === 'small')?.value).toBe(8);
  expect(theme.radii.find((token) => token.role === 'medium')?.value).toBe(16);

  const type = (role: string) =>
    theme.textStyles.find((token) => token.role === role);
  expect(type('heading1')).toMatchObject({ fontSize: 48 });
  expect(type('heading2')).toMatchObject({ fontSize: 32 });
  // Most of the text, not its opening line.
  expect(type('body')).toMatchObject({ fontSize: 17, lineHeight: 1.6 });
});

/** The colors a page is drawn with, by role. */
function drawn(css: string, html = '<h1>Hi</h1><button>Go</button>') {
  return Object.fromEntries(
    (readWebsite(html, css)?.colors ?? []).map((item) => [
      item.role,
      [item.light, item.dark],
    ]),
  );
}

it('follows the order of cascade layers', () => {
  const layers = '@layer base, theme;';
  const strong = 'html body { background: #111111 }';

  expect(
    drawn(`@layer base { ${strong} } body { background: #fffaf0 }`).background,
  ).toEqual(['#fffaf0', '#fffaf0']);
  expect(
    drawn(
      `${layers} @layer theme { body { background: #fffaf0 } } @layer base { ${strong} }`,
    ).background,
  ).toEqual(['#fffaf0', '#fffaf0']);
  expect(
    drawn(
      `@layer base { body { background: #fffaf0 !important } } html body { background: #111111 !important }`,
    ).background,
  ).toEqual(['#fffaf0', '#fffaf0']);
});

it('keeps styles for light or dark visitors apart', () => {
  const light =
    '@media (prefers-color-scheme: light) { body { background: #fffaf0 } }';
  const [sheet] = findStylesheets(
    '<style media="(prefers-color-scheme: dark)">body { background: #1a1208 }</style>',
    'https://acme.com/',
  );
  const dark = sheet && 'css' in sheet && wrapStyles(sheet.css, sheet.around);

  expect(drawn(`${light} ${dark}`).background).toEqual(['#fffaf0', '#1a1208']);
  // Only the button changes.
  expect(
    drawn(
      'button { background: #b91c1c; color: white } @media (prefers-color-scheme: dark) { button { background: #7f1d1d } }',
    ).primary,
  ).toEqual(['#b91c1c', '#7f1d1d']);
});

it('reads what a stylesheet imports, and the conditions it does under', () => {
  expect(
    readImports(`@layer a, b;
      @import url("a.css") layer(a) screen;
      @import "b.css" layer (prefers-color-scheme: dark);
      @import "c.css" print;
      p { color: red }`),
  ).toEqual([
    { css: '@layer a,b;' },
    { href: 'a.css', around: ['@layer a'] },
    {
      href: 'b.css',
      around: ['@layer ', '@media (prefers-color-scheme:dark)'],
    },
  ]);
});

it('says nothing about a page its styles do not touch', () => {
  expect(readWebsite('<h1>Hi</h1>', '.other { color: red }')).toBeUndefined();
  expect(
    drawn('', '<body style="background: #fffaf0"><h1>Hi</h1>').background,
  ).toEqual(['#fffaf0', '#fffaf0']);
  // Values it names still count, without the browser's own look beside them.
  const named = readWebsite('<h1>Hi</h1>', ':root { --brand: #b91c1c }');
  expect(named?.colors.map((item) => item.light)).toEqual(['#b91c1c']);
  expect(named?.textStyles).toEqual([]);
});

it('finds the stylesheets a page shows with, and nothing in a page without', () => {
  expect(findStylesheets(page, 'https://acme.com/about/')).toEqual([
    { href: 'https://acme.com/site.css', around: [] },
    { css: '.plain { color: red }', around: [] },
  ]);
  expect(
    readWebsite('<html><body><p>Hi</p></body></html>', ''),
  ).toBeUndefined();
});

it('gives up on styles made to take forever', () => {
  const deep = `${'<div class="a">'.repeat(90)}<p>${'x'.repeat(80)}</p>`;
  // Each part can match many elements, and the first never does.
  const slow = `.b ${'.a '.repeat(20)}p { color: red }`;

  expect(() => readWebsite(deep, slow)).toThrow('too long');
});
