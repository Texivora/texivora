import {
  createPageDocument,
  emptyLayout,
  type PageDocument,
  type ProjectTheme,
  placedGeometry,
  starterTheme,
} from '@texivora/kernel';
import { describe, expect, it } from 'vite-plus/test';
import {
  contentHeight,
  renderPage,
  renderSite,
  themeStylesheet,
} from '../src/index';

/** A page whose card and heading take every kind of token from the theme. */
function themedPage(): PageDocument {
  const document = createPageDocument();
  const root = document.nodes[0]!;

  if (root.type !== 'rectangle') {
    throw new Error('The page root is a rectangle.');
  }

  root.layout = {
    ...root.layout,
    gap: { token: 'tok_space_lg' },
    padding: {
      top: { token: 'tok_space_xl' },
      right: 0,
      bottom: { token: 'tok_space_xl' },
      left: 0,
    },
  };
  root.appearance = { fill: { token: 'tok_color_background' } };
  document.nodes.push(
    {
      id: 'card',
      parentId: 'root',
      type: 'rectangle',
      layout: emptyLayout,
      text: '',
      width: { mode: 'fill' },
      height: { mode: 'fixed', value: 100 },
      appearance: {
        fill: { token: 'tok_color_surface' },
        borderColor: { token: 'tok_color_border' },
        borderWidth: 1,
        radius: { token: 'tok_radius_large' },
      },
    },
    {
      id: 'title',
      parentId: 'root',
      type: 'text',
      variant: 'heading',
      text: 'Hello',
      width: { mode: 'fill' },
      height: { mode: 'fixed', value: 60 },
      appearance: {
        color: { token: 'tok_color_text' },
        textStyle: { token: 'tok_text_heading1' },
        fontSize: 12,
      },
    },
  );

  return document;
}

function withScheme(scheme: ProjectTheme['colorScheme']): ProjectTheme {
  return { ...starterTheme(), colorScheme: scheme };
}

describe('themed pages', () => {
  it('publishes colors as custom properties and resolves other tokens', () => {
    const { css } = renderPage(themedPage(), { theme: starterTheme() });

    expect(css).toContain(
      'background-color:var(--tx-color-tok_color_background)',
    );
    expect(css).toContain('background-color:var(--tx-color-tok_color_surface)');
    expect(css).toContain('border-color:var(--tx-color-tok_color_border)');
    expect(css).toContain('border-radius:16px');
    expect(css).toContain('color:var(--tx-color-tok_color_text)');
    // The text style wins over the element's own font size.
    expect(css).toContain('font-size:48px');
    expect(css).not.toContain('font-size:12px');
    expect(css).toContain('letter-spacing:-0.5px');
    expect(css).toContain('gap:24px');
    expect(css).toContain('padding:32px 0px');
  });

  it('shrinks spacing tokens and text styles on tablets and phones', () => {
    const { css } = renderPage(themedPage(), { theme: starterTheme() });
    const phoneStart = css.indexOf('@media (max-width:599.98px)');
    const tabletStart = css.indexOf(
      '@media (min-width:600px) and (max-width:1023.98px)',
    );
    const phone = css.slice(phoneStart);
    const tablet = css.slice(tabletStart, phoneStart);

    expect(tabletStart).toBeGreaterThan(-1);
    expect(phoneStart).toBeGreaterThan(tabletStart);

    expect(phone).toContain('font-size:34px');
    expect(phone).toContain('gap:16px');
    expect(phone).toContain('padding:16px 0px');
    expect(tablet).toContain('font-size:41px');
    expect(tablet).toContain('gap:18px');
    expect(tablet).toContain('padding:24px 0px');
  });

  it('keeps a spread row its stacked gap on phones when the gap is a token', () => {
    const document = themedPage();
    const root = document.nodes[0]!;
    document.nodes.push({
      id: 'row',
      parentId: root.id,
      type: 'rectangle',
      text: '',
      width: { mode: 'fill' },
      height: { mode: 'hug' },
      layout: {
        ...emptyLayout,
        direction: 'horizontal',
        justify: 'space-between',
        gap: { token: 'tok_space_lg' },
      },
    });
    const { css } = renderPage(document, { theme: starterTheme() });
    const phone = css.slice(css.indexOf('@media (max-width:599.98px)'));
    // The row is the fourth element, so its children's rule is .c3.
    const row = phone.slice(phone.indexOf('.c3{'));

    // Large is 24 pixels, and a phone draws the page's own Large gap at 16.
    expect(phone).toContain('gap:16px');
    expect(row.slice(0, row.indexOf('}'))).toContain('gap:24px');
  });

  it('counts spacing tokens in the height a page needs', () => {
    const document = themedPage();
    document.nodes[0]!.height = { mode: 'hug' };

    // 32 + 100 + 24 + 60 + 32
    expect(contentHeight(document, 'root', starterTheme())).toBe(248);
    // Without the theme, the spacing is zero.
    expect(contentHeight(document, 'root')).toBe(160);
  });

  it('falls back when a token is missing', () => {
    const document = themedPage();
    const card = document.nodes.find((node) => node.id === 'card')!;
    card.appearance = { radius: { token: 'tok_gone' } };
    card.position = placedGeometry({
      x: 0,
      y: 0,
      width: 10,
      height: 10,
    }).position;
    const { css } = renderPage(document, { theme: starterTheme() });
    const cardRule = css
      .split('\n')
      .find((rule) => rule.startsWith(`.e${document.nodes.indexOf(card)}{`));

    expect(cardRule).toBeDefined();
    expect(cardRule).not.toContain('border-radius');
  });

  it('writes the color scheme the site uses', () => {
    expect(themeStylesheet(withScheme('light'))).toBe(
      ':root{color-scheme:light;--tx-color-tok_color_background:#ffffff;--tx-color-tok_color_surface:#f8fafc;--tx-color-tok_color_text:#0f172a;--tx-color-tok_color_mutedText:#475569;--tx-color-tok_color_primary:#4f46e5;--tx-color-tok_color_onPrimary:#ffffff;--tx-color-tok_color_border:#e2e8f0}',
    );
    expect(themeStylesheet(withScheme('dark'))).toContain(
      ':root{color-scheme:dark;--tx-color-tok_color_background:#0b1120',
    );

    const system = themeStylesheet(withScheme('system'));

    expect(system).toContain(
      ':root{color-scheme:light dark;--tx-color-tok_color_background:#ffffff',
    );
    expect(system).toContain(
      '@media (prefers-color-scheme: dark){:root{--tx-color-tok_color_background:#0b1120',
    );
  });

  it('links the theme from every page of a themed site only', () => {
    const page = {
      id: '6f9619ff-8b86-4011-b42d-00c04fc964ff',
      name: 'Home',
      slug: '',
      document: themedPage(),
    };
    const themed = renderSite({
      name: 'Site',
      description: '',
      pages: [page],
      theme: starterTheme(),
    });
    const plain = renderSite({ name: 'Site', description: '', pages: [page] });
    const html = (files: typeof plain) =>
      files.find((file) => file.path === 'index.html')!.body;

    expect(themed.find((file) => file.path === '_site/_theme.css')?.body).toBe(
      themeStylesheet(starterTheme()),
    );
    expect(html(themed)).toContain(
      '<link rel="stylesheet" href="/_site/_theme.css">\n<link rel="stylesheet" href="/_site/index.css">',
    );
    expect(plain.some((file) => file.path === '_site/_theme.css')).toBe(false);
    expect(html(plain)).not.toContain('theme.css');
  });

  it('keeps the theme apart from a page whose slug is theme', () => {
    const files = renderSite({
      name: 'Site',
      description: '',
      pages: [
        {
          id: '6f9619ff-8b86-4011-b42d-00c04fc964ff',
          name: 'Theme',
          slug: 'theme',
          document: themedPage(),
        },
      ],
      theme: starterTheme(),
    });
    const paths = files.map((file) => file.path);

    expect(new Set(paths).size).toBe(paths.length);
    expect(paths).toEqual(
      expect.arrayContaining(['_site/_theme.css', '_site/theme.css']),
    );
  });
});
