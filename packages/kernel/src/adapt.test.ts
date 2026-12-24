import { describe, expect, it } from 'vite-plus/test';
import { adaptDocument, adaptTheme } from './adapt';
import {
  createPageDocument,
  emptyLayout,
  type PageDocument,
  type PageNode,
} from './pages';
import { resolveDocument } from './size-classes';
import { starterTheme } from './theme';

/**
 * The page from the size-class screenshots: a free desktop page holding a
 * 924 pixel row, centered, that spreads two squares apart.
 */
function page(): PageDocument {
  const document = createPageDocument();
  const root = document.nodes[0] as Extract<PageNode, { type: 'rectangle' }>;

  return {
    ...document,
    nodes: [
      { ...root, layout: emptyLayout },
      {
        id: 'row',
        parentId: root.id,
        type: 'rectangle',
        text: '',
        width: { mode: 'fixed', value: 924 },
        height: { mode: 'fixed', value: 734 },
        position: {
          mode: 'absolute',
          x: 0,
          y: 145,
          horizontal: 'center',
          vertical: 'top',
        },
        layout: {
          direction: 'horizontal',
          gap: 0,
          padding: { top: 0, right: 0, bottom: 0, left: 0 },
          align: 'center',
          justify: 'space-between',
          wrap: false,
        },
      },
      ...['a', 'b'].map(
        (id): PageNode => ({
          id,
          parentId: 'row',
          type: 'rectangle',
          text: '',
          width: { mode: 'fixed', value: 272 },
          height: { mode: 'fill' },
          layout: emptyLayout,
        }),
      ),
      {
        id: 'title',
        parentId: root.id,
        type: 'text',
        text: 'Hello',
        variant: 'heading',
        width: { mode: 'fixed', value: 300 },
        height: { mode: 'hug' },
        appearance: { fontSize: 64 },
      },
    ],
  };
}

function node(document: PageDocument, id: string) {
  return document.nodes.find((item) => item.id === id)!;
}

describe('adapting to narrower size classes', () => {
  it('leaves the base class alone', () => {
    const document = page();

    expect(adaptDocument(document, 'expanded', 'expanded')).toBe(document);
  });

  it('turns a spread out row into a column on phones', () => {
    const row = node(adaptDocument(page(), 'compact', 'expanded'), 'row');

    expect(row).toMatchObject({
      width: { mode: 'fill', max: 924 },
      height: { mode: 'hug' },
      position: { horizontal: 'center', x: 0 },
      layout: {
        direction: 'vertical',
        justify: 'start',
        align: 'center',
        gap: 24,
      },
    });
  });

  it("keeps a stacked row's token gap at the minimum on phones", () => {
    const theme = starterTheme();
    const withGap = (token: string): PageDocument => ({
      ...page(),
      nodes: page().nodes.map((item) =>
        item.id === 'row' && item.type === 'rectangle'
          ? { ...item, layout: { ...item.layout, gap: { token } } }
          : item,
      ),
    });
    // Large is 24 pixels, which phones would draw at 16.
    const large = withGap('tok_space_lg');
    // 3XL is 64 pixels, still 32 on phones, so it stays bound.
    const wide = withGap('tok_space_3xl');

    expect(
      node(adaptDocument(large, 'compact', 'expanded', theme), 'row'),
    ).toMatchObject({ layout: { gap: 24 } });
    expect(
      node(resolveDocument(wide, 'compact', 'expanded', theme), 'row'),
    ).toMatchObject({ layout: { gap: { token: 'tok_space_3xl' } } });
    // Without the theme, nothing tells how wide the token is.
    expect(
      node(adaptDocument(large, 'compact', 'expanded'), 'row'),
    ).toMatchObject({ layout: { gap: { token: 'tok_space_lg' } } });
  });

  it('keeps the height children filled in the row once it is a column', () => {
    const document = adaptDocument(page(), 'compact', 'expanded');

    expect(node(document, 'a').height).toEqual({ mode: 'fixed', value: 734 });
    expect(node(document, 'a').width).toEqual({ mode: 'fixed', value: 272 });
  });

  it('wraps rows on tablets and fits them to the width', () => {
    const row = node(adaptDocument(page(), 'medium', 'expanded'), 'row');

    expect(row).toMatchObject({
      width: { mode: 'fill', max: 924 },
      height: { mode: 'fixed', value: 734 },
      layout: { direction: 'horizontal', wrap: true },
    });
  });

  it('lets a child that stays in view scroll away once its row is split', () => {
    const base = page();
    const document: PageDocument = {
      ...base,
      nodes: base.nodes.map((item) =>
        item.id === 'a' || item.id === 'title'
          ? { ...item, sticky: { top: 24 } }
          : item,
      ),
    };
    const stickyOn = (size: 'medium' | 'compact', source = document) =>
      node(adaptDocument(source, size, 'expanded'), 'a').sticky;

    expect(stickyOn('compact')).toBe(false);
    // Both keep their width, so the second may wrap below the first.
    expect(stickyOn('medium')).toBe(false);
    // One that fills what is left shrinks instead, so they stay side by side.
    expect(
      stickyOn('medium', {
        ...document,
        nodes: document.nodes.map((item) =>
          item.id === 'b' ? { ...item, width: { mode: 'fill' } } : item,
        ),
      }),
    ).toEqual({ top: 24 });
    // Unless the others already need more than the row has.
    expect(
      stickyOn('medium', {
        ...document,
        nodes: document.nodes.map((item) =>
          item.id === 'b'
            ? { ...item, width: { mode: 'fill' } }
            : item.id === 'a'
              ? { ...item, width: { mode: 'fixed', value: 700 } }
              : item,
        ),
      }),
    ).toBe(false);
    // Outside a row, nothing moves below it.
    expect(
      node(adaptDocument(document, 'compact', 'expanded'), 'title').sticky,
    ).toEqual({ top: 24 });
  });

  it('keeps at most two grid columns on tablets and one column on phones', () => {
    const base = page();
    const grid = {
      ...base,
      nodes: base.nodes.map((item) =>
        item.id === 'row' && item.type === 'rectangle'
          ? { ...item, layout: { ...item.layout, columns: 4 } }
          : item,
      ),
    };
    const tablet = node(adaptDocument(grid, 'medium', 'expanded'), 'row');
    const phone = node(adaptDocument(grid, 'compact', 'expanded'), 'row');

    expect(tablet).toMatchObject({
      layout: { direction: 'horizontal', columns: 2, wrap: false },
    });
    expect(phone).toMatchObject({ layout: { direction: 'vertical' } });
    expect(phone.type === 'rectangle' && phone.layout.columns).toBeUndefined();
  });

  it('keeps the proportions of an image too wide for the class', () => {
    const document = page();
    const image = (id: string, width: number): PageNode => ({
      id,
      parentId: document.nodes[0]!.id,
      type: 'image',
      assetId: crypto.randomUUID(),
      alt: '',
      fit: 'cover',
      width: { mode: 'fixed', value: width },
      height: { mode: 'fixed', value: 400 },
    });
    const adapted = adaptDocument(
      {
        ...document,
        nodes: [...document.nodes, image('wide', 800), image('small', 300)],
      },
      'compact',
      'expanded',
    );

    expect(node(adapted, 'wide')).toMatchObject({
      width: { mode: 'fill', max: 800 },
      height: { mode: 'hug' },
    });
    expect(node(adapted, 'small')).toMatchObject({
      width: { mode: 'fixed', value: 300 },
      height: { mode: 'fixed', value: 400 },
    });
  });

  it('shrinks large type and spacing with minimums', () => {
    const document = page();
    const spaced: PageDocument = {
      ...document,
      nodes: document.nodes.map((item) =>
        item.id === 'row' && item.type === 'rectangle'
          ? {
              ...item,
              layout: {
                ...item.layout,
                justify: 'start',
                gap: 64,
                padding: { top: 96, right: 12, bottom: 20, left: 12 },
              },
            }
          : item,
      ),
    };
    const phone = adaptDocument(spaced, 'compact', 'expanded');
    const tablet = adaptDocument(spaced, 'medium', 'expanded');

    expect(node(phone, 'title').appearance?.fontSize).toBe(45);
    expect(node(tablet, 'title').appearance?.fontSize).toBe(54);
    expect(node(phone, 'row')).toMatchObject({
      layout: { gap: 32, padding: { top: 48, right: 12, bottom: 16 } },
    });
    expect(node(tablet, 'row')).toMatchObject({ layout: { gap: 48 } });
  });

  it('keeps elements that fit and combined shapes as they are', () => {
    const document = page();
    const shaped: PageDocument = {
      ...document,
      nodes: [
        ...document.nodes,
        {
          id: 'shape',
          parentId: document.nodes[0]!.id,
          type: 'rectangle',
          text: '',
          isGroup: true,
          operation: 'union',
          width: { mode: 'fixed', value: 800 },
          height: { mode: 'fixed', value: 200 },
          layout: emptyLayout,
        },
      ],
    };
    const phone = adaptDocument(shaped, 'compact', 'expanded');

    expect(node(phone, 'title').width).toEqual({ mode: 'fixed', value: 300 });
    expect(node(phone, 'shape').width).toEqual({ mode: 'fixed', value: 800 });
  });

  it('lets overrides win and the page turn adapting off', () => {
    const document = page();
    const kept: PageDocument = {
      ...document,
      nodes: document.nodes.map((item) =>
        item.id === 'row'
          ? {
              ...item,
              overrides: { compact: { layout: { direction: 'horizontal' } } },
            }
          : item,
      ),
    };

    expect(
      node(resolveDocument(kept, 'compact', 'expanded'), 'row'),
    ).toMatchObject({ layout: { direction: 'horizontal', gap: 24 } });
    expect(
      adaptDocument({ ...document, adapt: false }, 'compact', 'expanded'),
    ).toEqual({ ...document, adapt: false });
  });

  it('shrinks spacing tokens and text styles with the page', () => {
    const theme = starterTheme();
    const phone = adaptTheme(theme, 'compact');
    const tablet = adaptTheme(theme, 'medium');
    const value = (adapted: typeof theme, id: string) =>
      adapted.spacing.find((token) => token.id === id)?.value;
    const fontSize = (adapted: typeof theme, id: string) =>
      adapted.textStyles.find((token) => token.id === id)?.fontSize;

    expect(value(phone, 'tok_space_3xl')).toBe(32);
    expect(value(tablet, 'tok_space_3xl')).toBe(48);
    expect(value(phone, 'tok_space_md')).toBe(16);
    expect(fontSize(phone, 'tok_text_heading1')).toBe(34);
    expect(fontSize(tablet, 'tok_text_heading1')).toBe(41);
    expect(fontSize(phone, 'tok_text_body')).toBe(16);
  });

  it('keeps the theme on desktops', () => {
    const theme = starterTheme();

    expect(adaptTheme(theme, 'expanded')).toBe(theme);
  });

  it('keeps a phone-first page in a centered column on wider screens', () => {
    const phone = page();
    const root = (document: PageDocument) =>
      document.nodes[0] as Extract<PageNode, { type: 'rectangle' }>;

    expect(
      root(adaptDocument(phone, 'medium', 'compact')).layout.contentWidth,
    ).toBe(640);
    expect(
      root(adaptDocument(phone, 'expanded', 'compact')).layout.contentWidth,
    ).toBe(640);
    // Nothing else changes: phone designs aren't shrunk or reflowed.
    expect(adaptDocument(phone, 'medium', 'compact').nodes.slice(1)).toEqual(
      phone.nodes.slice(1),
    );
    expect(adaptDocument(phone, 'compact', 'compact')).toBe(phone);
    expect(
      adaptDocument({ ...phone, adapt: false }, 'medium', 'compact'),
    ).toEqual({ ...phone, adapt: false });

    // The page's own width wins, and 0 keeps the content full width.
    const own = {
      ...phone,
      nodes: [
        { ...root(phone), layout: { ...root(phone).layout, contentWidth: 0 } },
        ...phone.nodes.slice(1),
      ],
    };

    expect(
      root(adaptDocument(own, 'medium', 'compact')).layout.contentWidth,
    ).toBe(0);
  });
});
