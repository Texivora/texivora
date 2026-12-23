import {
  createPageDocument,
  emptyLayout,
  type PageDocument,
  type PageNode,
} from '@texivora/kernel';
import { describe, expect, it } from 'vite-plus/test';
import { contentHeight, renderPage, renderSite } from '../src/index';

const compact = '@media (max-width:599.98px)';
const medium = '@media (min-width:600px) and (max-width:1023.98px)';
const expanded = '@media (min-width:1024px)';

/** A page with a row of two cards and a note, as the tests override them. */
function page(overrides: {
  row?: PageNode['overrides'];
  note?: Pick<Partial<PageNode>, 'hidden' | 'overrides' | 'height'>;
}): PageDocument {
  const document = createPageDocument();
  const card = (id: string): PageNode => ({
    id,
    parentId: 'row',
    type: 'rectangle',
    text: '',
    width: { mode: 'fixed', value: 300 },
    height: { mode: 'fixed', value: 200 },
    layout: emptyLayout,
  });

  return {
    ...document,
    nodes: [
      ...document.nodes,
      {
        id: 'row',
        parentId: 'root',
        type: 'rectangle',
        text: '',
        width: { mode: 'fill' },
        height: { mode: 'hug' },
        layout: { ...emptyLayout, direction: 'horizontal', gap: 24 },
        overrides: overrides.row,
      },
      card('first'),
      card('second'),
      {
        id: 'note',
        parentId: 'root',
        type: 'text',
        text: 'Phone only',
        variant: 'paragraph',
        width: { mode: 'hug' },
        height: { mode: 'fixed', value: 100 },
        ...overrides.note,
      },
    ],
  };
}

/** The rules inside one media query of a stylesheet. */
function queryRules(css: string, query: string) {
  const start = css.indexOf(`${query}{`);

  return start < 0 ? '' : css.slice(start + query.length + 1).split('}\n@')[0]!;
}

function viewport(document: PageDocument, base?: 'compact' | 'expanded') {
  const [index] = renderSite({
    name: 'Site',
    description: '',
    pages: [{ id: crypto.randomUUID(), name: 'Home', slug: '', document }],
    base,
  });

  return index!.body.match(/name="viewport" content="([^"]+)"/)?.[1];
}

describe('size-class overrides', () => {
  it('adds no media queries and keeps scaling a page that does not adapt', () => {
    const fixed = { ...page({}), adapt: false };
    const { css } = renderPage(fixed, { fillWindow: true });

    expect(css).not.toContain('@media');
    expect(viewport(fixed)).toBe('width=1440');
    // Phone-first apps lay out for the phone's width.
    expect(viewport(fixed, 'compact')).toBe('width=device-width');
  });

  it('adapts a page without overrides to tablets and phones', () => {
    const document = page({});
    const { css } = renderPage(document, { fillWindow: true });
    const row = document.nodes.findIndex((node) => node.id === 'row');

    expect(queryRules(css, expanded)).toContain('flex-direction:row');
    expect(queryRules(css, medium)).toContain('flex-wrap:wrap');
    expect(queryRules(css, compact)).toContain(`.c${row}{`);
    expect(queryRules(css, compact)).toContain('flex-direction:column');
    expect(viewport(document)).toBe('width=device-width');
  });

  it('lays a grid out in columns, fewer on tablets and one on phones', () => {
    const plain = page({});
    const document = {
      ...plain,
      nodes: [
        ...plain.nodes.map((node) =>
          node.id === 'row' && node.type === 'rectangle'
            ? { ...node, layout: { ...node.layout, columns: 3 } }
            : node,
        ),
        {
          ...plain.nodes.find((node) => node.id === 'first')!,
          id: 'third',
        },
      ],
    };
    const { css } = renderPage(document, { fillWindow: true });

    expect(queryRules(css, expanded)).toContain('display:grid');
    expect(queryRules(css, expanded)).toContain(
      'grid-template-columns:repeat(3, minmax(0, 1fr))',
    );
    expect(queryRules(css, medium)).toContain(
      'grid-template-columns:repeat(2, minmax(0, 1fr))',
    );
    expect(queryRules(css, compact)).toContain('flex-direction:column');
    expect(queryRules(css, compact)).not.toContain('grid-template-columns');
    // Three cards in two columns take two lines, with the gap between.
    expect(
      contentHeight(
        {
          ...document,
          nodes: document.nodes.map((node) =>
            node.id === 'row' && node.type === 'rectangle'
              ? { ...node, layout: { ...node.layout, columns: 2 } }
              : node,
          ),
        },
        'row',
      ),
    ).toBe(424);
  });

  it('keeps a list that scrolls sideways on one line, showing fewer copies', () => {
    const list = page({});
    const { css } = renderPage(
      {
        ...list,
        nodes: list.nodes.map((node) =>
          node.id === 'row' && node.type === 'rectangle'
            ? {
                ...node,
                list: { variable: '00000000-0000-4000-8000-000000000001' },
                layout: {
                  ...node.layout,
                  wrap: false,
                  columns: 3,
                  oneLine: true,
                  scroll: true,
                },
              }
            : node,
        ),
      },
      { fillWindow: true },
    );

    expect(queryRules(css, expanded)).toMatch(/grid-auto-columns:calc\(.* 3\)/);
    expect(queryRules(css, medium)).toMatch(/grid-auto-columns:calc\(.* 2\)/);
    expect(queryRules(css, compact)).toMatch(/grid-auto-columns:calc\(.* 1\)/);
    expect(queryRules(css, compact)).toContain('overflow:auto');
    expect(queryRules(css, compact)).not.toContain('flex-direction:column');
  });

  it('keeps an element in view where its size class says so', () => {
    const document = page({ note: { height: { mode: 'hug' } } });
    const sticky: PageDocument = {
      ...document,
      nodes: document.nodes.map((node) =>
        node.id === 'first'
          ? { ...node, height: { mode: 'fill' }, sticky: { top: 24 } }
          : node.id === 'note'
            ? {
                ...node,
                height: { mode: 'fixed', value: 60 },
                sticky: { top: 0 },
                overrides: { compact: { sticky: false } },
              }
            : node.id === 'root' && node.type === 'rectangle'
              ? { ...node, layout: { ...node.layout, scroll: true } }
              : node,
      ),
    };
    const { css } = renderPage(sticky, { fillWindow: true });
    const rules = (query: string, id: string) =>
      new RegExp(
        `\\.e${sticky.nodes.findIndex((node) => node.id === id)}\\{([^}]*)`,
      ).exec(queryRules(css, query))?.[1];

    // Beside others it is as tall as its content, up to the window's height.
    expect(rules(expanded, 'first')).toContain('position:sticky');
    expect(rules(expanded, 'first')).toContain('align-self:flex-start');
    expect(rules(expanded, 'first')).toContain(
      'max-height:calc(100dvh - 24px)',
    );
    expect(rules(compact, 'first')).toContain('position:relative');
    expect(rules(expanded, 'note')).toContain('position:sticky');
    expect(rules(compact, 'note')).toContain('position:relative');
    // The window scrolls the page, and links stop below its header.
    expect(css).not.toContain('overscroll-behavior');
    expect(queryRules(css, expanded)).toContain(
      'html{scroll-padding-top:60px}',
    );
    expect(queryRules(css, compact)).not.toContain('scroll-padding-top:60px');
  });

  it('leaves room above sections for a header sized by its text', () => {
    const document = page({});
    const headed: PageDocument = {
      ...document,
      nodes: document.nodes.flatMap((node): PageNode[] =>
        node.id === 'row' && node.type === 'rectangle'
          ? [
              {
                ...node,
                layout: {
                  ...node.layout,
                  direction: 'vertical',
                  padding: { top: 16, right: 16, bottom: 16, left: 16 },
                },
                // In view on phones only, where the text wraps.
                overrides: { compact: { sticky: { top: 0 } } },
              },
              {
                id: 'title',
                parentId: 'row',
                type: 'text',
                text: 'A title too long for one line on a phone',
                variant: 'heading',
                width: { mode: 'fill' },
                height: { mode: 'hug' },
              },
            ]
          : node.parentId === 'row'
            ? []
            : [node],
      ),
    };
    const { css } = renderPage(headed, { fillWindow: true });
    const room = (query: string) =>
      Number(/scroll-padding-top:(\d+)px/.exec(queryRules(css, query))?.[1]);

    expect(room(expanded)).toBeNaN();
    // Two lines of 24 pixel type or more, and the padding.
    expect(room(compact)).toBeGreaterThan(32 + 2 * 24 * 1.4);
    expect(room(compact)).toBeLessThanOrEqual(320);
  });

  it('limits an element in view to the frame it scrolls in', () => {
    const document = page({});
    const framed: PageDocument = {
      ...document,
      nodes: document.nodes.map((node) =>
        node.id === 'row' && node.type === 'rectangle'
          ? {
              ...node,
              height: { mode: 'fixed', value: 300 },
              layout: { ...node.layout, scroll: true },
            }
          : node.id === 'first'
            ? { ...node, height: { mode: 'hug' }, sticky: { top: 10 } }
            : node,
      ),
    };

    expect(renderPage(framed, { fillWindow: true }).css).toContain(
      'max-height:calc(min(100dvh, 300px) - 10px)',
    );
  });

  it('gives an overridden element one rule per size class', () => {
    const document = page({
      row: { compact: { layout: { direction: 'vertical', gap: 8 } } },
    });
    const { css } = renderPage(document, { fillWindow: true });
    const row = document.nodes.findIndex((node) => node.id === 'row');

    // The row's children box differs by class; the cards don't.
    expect(css.slice(0, css.indexOf('@media'))).not.toContain(`.c${row}{`);
    expect(queryRules(css, expanded)).toContain(`.c${row}{`);
    expect(queryRules(css, expanded)).toContain('flex-direction:row');
    expect(queryRules(css, medium)).toContain('flex-direction:row');
    expect(queryRules(css, compact)).toContain('flex-direction:column');
    expect(queryRules(css, compact)).toContain('gap:8px');
    expect(css).toMatch(/^\.e2\{/m);
    expect(viewport(document)).toBe('width=device-width');
  });

  it('cascades medium overrides into compact', () => {
    const { css } = renderPage(
      page({ row: { medium: { layout: { gap: 12 } } } }),
      { fillWindow: true },
    );

    expect(queryRules(css, medium)).toContain('gap:12px');
    expect(queryRules(css, compact)).toContain('gap:12px');
    expect(queryRules(css, expanded)).toContain('gap:24px');
  });

  it('hides an element where it is hidden and leaves it out of heights', () => {
    const document = page({
      note: { hidden: true, overrides: { compact: { hidden: false } } },
    });
    const { css } = renderPage(document, { fillWindow: true });
    const note = document.nodes.findIndex((node) => node.id === 'note');

    expect(queryRules(css, expanded)).toContain(`.e${note}{`);
    expect(queryRules(css, expanded)).toMatch(
      new RegExp(`\\.e${note}\\{[^}]*display:none`),
    );
    expect(queryRules(css, compact)).not.toMatch(
      new RegExp(`\\.e${note}\\{[^}]*display:none`),
    );
    // A tall hidden note doesn't make the page taller.
    const tall = { height: { mode: 'fixed', value: 2000 } } as const;

    expect(
      contentHeight(page({ note: { ...tall, hidden: true } }), 'root'),
    ).toBe(1024);
    expect(contentHeight(page({ note: tall }), 'root')).toBeGreaterThan(2000);
  });

  it('follows a phone-first page outwards from compact', () => {
    const { css } = renderPage(
      page({ row: { expanded: { layout: { gap: 48 } } } }),
      { fillWindow: true, base: 'compact' },
    );

    expect(queryRules(css, compact)).toContain('gap:24px');
    expect(queryRules(css, medium)).toContain('gap:24px');
    expect(queryRules(css, expanded)).toContain('gap:48px');
  });

  it('keeps a phone-first page in a centered column on wider screens', () => {
    const { css } = renderPage(page({}), { fillWindow: true, base: 'compact' });
    const column = (rules: string) => rules.match(/\.c0\{[^}]*\}/)?.[0] ?? '';

    expect(column(queryRules(css, compact))).not.toContain('max-width');
    expect(column(queryRules(css, medium))).toContain('max-width:640px');
    expect(column(queryRules(css, medium))).toContain('margin-inline:auto');
    expect(column(queryRules(css, expanded))).toContain('max-width:640px');
    expect(viewport(page({}), 'compact')).toBe('width=device-width');
  });

  it('lets a page set its own content width or turn the column off', () => {
    const own = page({});
    const root = own.nodes[0] as Extract<PageNode, { type: 'rectangle' }>;
    root.layout = { ...root.layout, contentWidth: 1200 };
    const { css } = renderPage(own, { fillWindow: true });

    expect(css).toContain('max-width:1200px');

    const fixed = renderPage(
      { ...page({}), adapt: false },
      { fillWindow: true, base: 'compact' },
    );

    expect(fixed.css).not.toContain('max-width:640px');
  });
});
