import {
  createPageDocument,
  currentPageDocument,
  type PageDocument,
  type PageNode,
  resolveDocument,
} from '@texivora/kernel';
import { describe, expect, it } from 'vite-plus/test';
import {
  adaptedGroups,
  editInSizeClass,
  keepOwnValues,
  overriddenGroups,
  resetOverride,
  setHidden,
  shownElsewhere,
} from '../src/routes/_studio/projects/-utils/size-overrides';

/** A desktop page with a horizontal row holding a note. */
function page(): PageDocument {
  const document = createPageDocument();

  return {
    ...document,
    nodes: [
      ...document.nodes,
      {
        id: 'row',
        parentId: 'root',
        type: 'rectangle',
        text: '',
        width: { mode: 'fixed', value: 800 },
        height: { mode: 'hug' },
        layout: {
          direction: 'horizontal',
          gap: 24,
          padding: { top: 8, right: 8, bottom: 8, left: 8 },
          align: 'start',
          justify: 'start',
          wrap: false,
        },
        appearance: { fill: '#ff0000' },
      },
      {
        id: 'note',
        parentId: 'row',
        type: 'text',
        text: 'Hello',
        variant: 'paragraph',
        width: { mode: 'fixed', value: 600 },
        height: { mode: 'hug' },
      },
    ] as PageNode[],
  };
}

function node(document: PageDocument, id: string) {
  return document.nodes.find((item) => item.id === id)!;
}

/** Edits a page as it looks in a desktop-first class, written back. */
function edit(
  document: PageDocument,
  size: 'medium' | 'compact',
  change: (node: PageNode) => PageNode,
  id = 'row',
) {
  const shown = resolveDocument(document, size, 'expanded');
  const next = {
    ...shown,
    nodes: shown.nodes.map((item) => (item.id === id ? change(item) : item)),
  };
  const result = editInSizeClass(document, shown, next, size, 'expanded');

  if (!result.document) {
    throw new Error(result.error);
  }

  return result.document;
}

describe('editing in a size class', () => {
  it('passes base class changes through', () => {
    const document = page();

    expect(
      editInSizeClass(document, document, document, 'expanded', 'expanded')
        .document,
    ).toBe(document);
  });

  it('writes sizes as an override and keeps the base', () => {
    const result = edit(page(), 'compact', (item) => ({
      ...item,
      width: { mode: 'fill' },
    }));

    expect(node(result, 'row').width).toEqual({ mode: 'fixed', value: 800 });
    expect(node(result, 'row').overrides).toEqual({
      compact: { width: { mode: 'fill' } },
    });
  });

  it('writes layout and padding field by field', () => {
    const result = edit(page(), 'medium', (item) =>
      item.type === 'rectangle'
        ? {
            ...item,
            layout: {
              ...item.layout,
              direction: 'vertical',
              padding: { ...item.layout.padding, top: 16 },
            },
          }
        : item,
    );

    expect(node(result, 'row').overrides).toEqual({
      medium: { layout: { direction: 'vertical', padding: { top: 16 } } },
    });
  });

  it('turns a grid from a wider class into a row', () => {
    const document = page();
    const grid = {
      ...document,
      nodes: document.nodes.map((item) =>
        item.id === 'row' && item.type === 'rectangle'
          ? { ...item, layout: { ...item.layout, columns: 3 } }
          : item,
      ),
    };

    const columns = (from: PageDocument, size: 'medium' | 'expanded') => {
      const shown = node(resolveDocument(from, size, 'expanded'), 'row');

      return shown.type === 'rectangle' ? shown.layout.columns : null;
    };

    const setColumns = (from: PageDocument, count: number | undefined) =>
      edit(from, 'medium', (item) => {
        if (item.type !== 'rectangle') {
          return item;
        }

        const { columns: _, ...layout } = item.layout;

        return {
          ...item,
          layout: { ...layout, ...(count && { columns: count }) },
        };
      });
    const result = setColumns(grid, undefined);

    expect(currentPageDocument.safeParse(result).success).toBe(true);
    expect(columns(result, 'medium')).toBeUndefined();
    expect(columns(result, 'expanded')).toBe(3);
    expect(columns(setColumns(result, 2), 'medium')).toBe(2);
  });

  it('drops an override once it matches the class it cascades from', () => {
    const tablet = edit(page(), 'medium', (item) => ({
      ...item,
      width: { mode: 'fixed', value: 500 },
    }));
    const phone = edit(tablet, 'compact', (item) => ({
      ...item,
      width: { mode: 'fixed', value: 300 },
    }));
    const back = edit(phone, 'compact', (item) => ({
      ...item,
      width: { mode: 'fixed', value: 500 },
    }));

    expect(node(back, 'row').overrides).toEqual({
      medium: { width: { mode: 'fixed', value: 500 } },
    });
  });

  it('writes a cleared fill as transparent', () => {
    const result = edit(page(), 'compact', (item) => ({
      ...item,
      appearance: {},
    }));

    expect(node(result, 'row').overrides).toEqual({
      compact: { appearance: { fill: 'transparent' } },
    });
  });

  it('refuses clearing a field that has no cleared value', () => {
    const document = page();
    const shown = {
      ...document,
      nodes: document.nodes.map((item) =>
        item.id === 'note' ? { ...item, appearance: { fontSize: 20 } } : item,
      ),
    };
    const next = {
      ...shown,
      nodes: shown.nodes.map((item) =>
        item.id === 'note' ? { ...item, appearance: {} } : item,
      ),
    };

    expect(
      editInSizeClass(shown, shown, next, 'compact', 'expanded').error,
    ).toContain('Phone');
  });

  it('changes text in every class', () => {
    const result = edit(
      page(),
      'compact',
      (item) => ({ ...item, text: 'Hi' }) as PageNode,
      'note',
    );

    expect(node(result, 'note')).toMatchObject({ text: 'Hi' });
    expect(node(result, 'note').overrides).toBeUndefined();
  });

  it('adds new elements to every class and removes deleted ones', () => {
    const document = page();
    const shown = resolveDocument(document, 'compact', 'expanded');
    const added = {
      ...shown,
      nodes: [
        ...shown.nodes.filter((item) => item.id !== 'note'),
        { ...node(shown, 'note'), id: 'other' },
      ],
    };
    const result = editInSizeClass(
      document,
      shown,
      added,
      'compact',
      'expanded',
    ).document!;

    expect(result.nodes.map((item) => item.id)).toEqual([
      'root',
      'row',
      'other',
    ]);
  });

  it('resets a group of fields', () => {
    const result = edit(page(), 'compact', (item) => ({
      ...item,
      width: { mode: 'fill' },
      appearance: { fill: '#00ff00' },
    }));

    expect(overriddenGroups(node(result, 'row'), 'compact')).toEqual([
      'size',
      'appearance',
    ]);

    const reset = resetOverride(result, 'row', 'compact', 'size');

    expect(node(reset, 'row').overrides).toEqual({
      compact: { appearance: { fill: '#00ff00' } },
    });
  });

  it('hides in one class and shows again', () => {
    const hidden = setHidden(page(), 'note', true, 'compact', 'expanded');

    expect(node(hidden, 'note').overrides).toEqual({
      compact: { hidden: true },
    });
    expect(shownElsewhere(node(hidden, 'note'), 'compact', 'expanded')).toEqual(
      ['expanded', 'medium'],
    );
    expect(
      node(setHidden(hidden, 'note', false, 'compact', 'expanded'), 'note')
        .overrides,
    ).toBeUndefined();
  });

  it('hides in the base as the element itself', () => {
    const hidden = setHidden(page(), 'note', true, 'expanded', 'expanded');

    expect(node(hidden, 'note').hidden).toBe(true);
    expect(
      shownElsewhere(node(hidden, 'note'), 'expanded', 'expanded'),
    ).toEqual([]);
  });

  it('marks what a class adapts and keeps own values on request', () => {
    // The 800 pixel row is wider than phones allow and becomes a column.
    expect(adaptedGroups(page(), 'row', 'compact', 'expanded')).toEqual([
      'size',
      'layout',
    ]);

    const kept = keepOwnValues(page(), 'row', 'compact', 'layout');
    const phone = resolveDocument(kept, 'compact', 'expanded');

    expect(node(phone, 'row')).toMatchObject({
      layout: { direction: 'horizontal', gap: 24 },
    });
  });

  it('writes an override that keeps a row a row on phones', () => {
    const result = edit(page(), 'compact', (item) =>
      item.type === 'rectangle'
        ? { ...item, layout: { ...item.layout, direction: 'horizontal' } }
        : item,
    );

    // The base is already horizontal, but phones adapt it to a column.
    expect(node(result, 'row').overrides?.compact?.layout).toEqual({
      direction: 'horizontal',
    });
  });

  it('keeps a phone page full width on tablets on request', () => {
    const phone = createPageDocument();

    expect(adaptedGroups(phone, 'root', 'medium', 'compact')).toEqual([
      'layout',
    ]);

    const kept = keepOwnValues(phone, 'root', 'medium', 'layout');
    const root = node(resolveDocument(kept, 'medium', 'compact'), 'root');

    expect(root.type === 'rectangle' && root.layout.contentWidth).toBe(0);
  });
});
