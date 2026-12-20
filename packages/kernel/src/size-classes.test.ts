import { describe, expect, it } from 'vite-plus/test';
import {
  createPageDocument,
  currentPageDocument,
  emptyLayout,
  type PageNode,
  pageDocument,
  pageDocumentVersion,
} from './pages';
import {
  baseSizeClass,
  cascadesFrom,
  resolveDocument,
  resolveNode,
  sizeClassForWidth,
} from './size-classes';
import { missingTokens, starterTheme, tokenUses } from './theme';

const root = createPageDocument().nodes[0]!;

function row(overrides: PageNode['overrides']): PageNode {
  return {
    id: 'row',
    parentId: 'root',
    type: 'rectangle',
    text: '',
    width: { mode: 'fixed', value: 600 },
    height: { mode: 'hug' },
    layout: {
      ...emptyLayout,
      direction: 'horizontal',
      gap: 24,
      padding: { top: 8, right: 8, bottom: 8, left: 8 },
    },
    appearance: { fill: '#ffffff', radius: 4 },
    overrides,
  };
}

function valid(nodes: unknown[]) {
  return currentPageDocument.safeParse({ version: pageDocumentVersion, nodes })
    .success;
}

describe('size classes', () => {
  it('names the class of a window width and the base of each app', () => {
    expect(sizeClassForWidth(393)).toBe('compact');
    expect(sizeClassForWidth(599)).toBe('compact');
    expect(sizeClassForWidth(600)).toBe('medium');
    expect(sizeClassForWidth(1023)).toBe('medium');
    expect(sizeClassForWidth(1024)).toBe('expanded');
    expect(baseSizeClass('web')).toBe('expanded');
    expect(baseSizeClass('mobile')).toBe('compact');
    expect(baseSizeClass('extension')).toBe('compact');
    expect(cascadesFrom('compact', 'expanded')).toBe('medium');
    expect(cascadesFrom('expanded', 'expanded')).toBeUndefined();
    expect(cascadesFrom('expanded', 'compact')).toBe('medium');
  });

  it('cascades desktop-first from the base through medium to compact', () => {
    const node = row({
      medium: { layout: { gap: 16 } },
      compact: {
        layout: { direction: 'vertical', padding: { top: 0 } },
        width: { mode: 'fill' },
      },
    });

    expect(resolveNode(node, 'expanded', 'expanded')).toEqual(row(undefined));
    expect(resolveNode(node, 'medium', 'expanded')).toMatchObject({
      layout: { direction: 'horizontal', gap: 16 },
      width: { mode: 'fixed', value: 600 },
    });
    // Compact keeps medium's gap and changes only the top padding.
    expect(resolveNode(node, 'compact', 'expanded')).toMatchObject({
      layout: {
        direction: 'vertical',
        gap: 16,
        padding: { top: 0, right: 8, bottom: 8, left: 8 },
      },
      width: { mode: 'fill' },
    });
    expect(resolveNode(node, 'compact', 'expanded')).not.toHaveProperty(
      'overrides',
    );
  });

  it('cascades phone-first the other way and ignores the base class', () => {
    const node = row({
      compact: { layout: { gap: 99 } },
      medium: { appearance: { radius: 12 } },
      expanded: { hidden: true },
    });

    expect(resolveNode(node, 'compact', 'compact')).toMatchObject({
      layout: { gap: 24 },
    });
    expect(resolveNode(node, 'medium', 'compact')).toMatchObject({
      appearance: { fill: '#ffffff', radius: 12 },
    });
    expect(resolveNode(node, 'expanded', 'compact')).toMatchObject({
      hidden: true,
      appearance: { radius: 12 },
    });
  });

  it('shows an element in one class only through hidden', () => {
    const phoneOnly = { ...row({ compact: { hidden: false } }), hidden: true };
    const document = {
      ...createPageDocument(),
      nodes: [root, phoneOnly],
    };

    expect(
      resolveDocument(document, 'expanded', 'expanded').nodes[1]?.hidden,
    ).toBe(true);
    expect(
      resolveDocument(document, 'compact', 'expanded').nodes[1]?.hidden,
    ).toBe(false);
  });

  it('validates overrides as version 6 and keeps the page and shapes whole', () => {
    expect(valid([root, row({ compact: { layout: { gap: 0 } } })])).toBe(true);
    // Overrides never change what an element is.
    expect(valid([root, row({ compact: { text: 'Phone' } as never })])).toBe(
      false,
    );
    expect(
      valid([
        root,
        {
          id: 'text',
          parentId: 'root',
          type: 'text',
          text: 'Hi',
          variant: 'paragraph',
          width: { mode: 'hug' },
          height: { mode: 'hug' },
          overrides: { compact: { layout: { gap: 0 } } },
        },
      ]),
    ).toBe(false);
    expect(valid([{ ...root, overrides: { compact: { hidden: true } } }])).toBe(
      false,
    );
    expect(valid([{ ...root, hidden: true }])).toBe(false);
    expect(
      valid([
        root,
        {
          ...row(undefined),
          isGroup: true,
          operation: 'union',
          layout: emptyLayout,
          overrides: { compact: { width: { mode: 'fill' } } },
        },
        {
          id: 'dot',
          parentId: 'row',
          type: 'circle',
          width: { mode: 'fixed', value: 10 },
          height: { mode: 'fixed', value: 10 },
        },
      ]),
    ).toBe(false);
  });

  it('reads version 5 pages as version 6', () => {
    const page = { ...createPageDocument(), version: 5 };

    expect(pageDocument.parse(page)).toEqual(createPageDocument());
  });

  it('counts tokens used only in an override', () => {
    const document = {
      ...createPageDocument(),
      nodes: [
        root,
        row({
          compact: {
            appearance: { textStyle: { token: 'tok_text_small' } },
            layout: { padding: { left: { token: 'tok_space_gone' } } },
          },
        }),
      ],
    };

    expect([...tokenUses(document)].sort()).toEqual([
      'tok_space_gone',
      'tok_text_small',
    ]);
    expect(missingTokens(document, starterTheme())).toEqual(['tok_space_gone']);
  });
});
