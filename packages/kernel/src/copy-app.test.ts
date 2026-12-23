import { describe, expect, it } from 'vite-plus/test';
import { adapts, adaptTheme } from './adapt';
import { copyAppPages, rebasePage } from './copy-app';
import {
  createPageDocument,
  emptyLayout,
  type PageDocument,
  type PageNode,
  withPageFrame,
} from './pages';
import { resolveDocument, type SizeClass } from './size-classes';
import { spacingValue, starterTheme, typography } from './theme';

const homeId = '00000000-0000-4000-8000-000000000001';
const aboutId = '00000000-0000-4000-8000-000000000002';
const elsewhereId = '00000000-0000-4000-8000-000000000003';

/**
 * A desktop page: a centered row spreading two squares apart, a title that
 * phones color differently, a note phones hide, and two links.
 */
function desktopPage(): PageDocument {
  const document = withPageFrame(createPageDocument(), 'desktop');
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
        height: { mode: 'fixed', value: 600 },
        position: {
          mode: 'absolute',
          x: 0,
          y: 100,
          horizontal: 'center',
          vertical: 'top',
        },
        layout: {
          direction: 'horizontal',
          gap: 0,
          padding: { top: 32, right: 32, bottom: 32, left: 32 },
          align: 'center',
          justify: 'space-between',
          wrap: false,
        },
        appearance: { fill: '#eeeeee', radius: 16 },
        overrides: { compact: { appearance: { radius: 0 } } },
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
        text: 'Welcome',
        variant: 'heading',
        width: { mode: 'fixed', value: 600 },
        height: { mode: 'hug' },
        position: {
          mode: 'absolute',
          x: 40,
          y: 20,
          horizontal: 'left',
          vertical: 'top',
        },
        appearance: { fontSize: 48, color: '#111111' },
        overrides: { medium: { appearance: { color: '#222222' } } },
        action: { type: 'navigate', pageId: aboutId },
      },
      {
        id: 'note',
        parentId: root.id,
        type: 'text',
        text: 'Desktop only',
        variant: 'paragraph',
        width: { mode: 'hug' },
        height: { mode: 'hug' },
        overrides: { compact: { hidden: true } },
        action: { type: 'navigate', pageId: elsewhereId },
      },
    ],
  };
}

/** An element as a class shows it, without the page frame it can't keep. */
function shown(document: PageDocument, size: SizeClass, phone: boolean) {
  return resolveDocument(
    document,
    size,
    phone ? 'compact' : 'expanded',
  ).nodes.map((node) => {
    // Left out, an element is shown, as false says.
    const { overrides: _overrides, hidden, ...visible } = node;
    const own = hidden ? { ...visible, hidden } : visible;

    if (node.parentId !== null || node.type !== 'rectangle') {
      return own;
    }

    const { width: _width, height: _height, ...rest } = own as typeof node;

    return {
      ...rest,
      layout: { ...node.layout, contentWidth: node.layout.contentWidth ?? 0 },
    };
  });
}

describe('copying an app', () => {
  it('starts a phone copy from the phone layout and keeps every class', () => {
    const original = desktopPage();
    const { document, notes } = rebasePage(original, 'expanded', 'compact');

    for (const size of ['compact', 'medium', 'expanded'] as const) {
      expect(shown(document, size, true)).toEqual(shown(original, size, false));
    }

    expect(notes).toEqual([]);
    const row = document.nodes.find((node) => node.id === 'row')!;
    // The phone layout is the copy's own: a column without the radius.
    expect(row).toMatchObject({
      layout: { direction: 'vertical' },
      appearance: { radius: 0 },
      overrides: {
        medium: {
          layout: { direction: 'horizontal', wrap: true },
          appearance: { radius: 16 },
        },
        expanded: {
          width: { mode: 'fixed', value: 924 },
          layout: { wrap: false },
        },
      },
    });
    expect(document.nodes.find((node) => node.id === 'note')).toMatchObject({
      hidden: true,
      overrides: { medium: { hidden: false } },
    });
  });

  it('points links on words at the copies, and keeps the words of others', () => {
    const copyId = '00000000-0000-4000-8000-00000000000b';
    const document = desktopPage();
    const title = document.nodes.find((node) => node.id === 'title')!;
    const outside = '00000000-0000-4000-8000-0000000000ff';
    Object.assign(title, {
      action: undefined,
      links: {
        text: [
          'See ',
          { words: 'about', action: { type: 'navigate', pageId: aboutId } },
          ' and ',
          { words: 'more', action: { type: 'navigate', pageId: outside } },
        ],
      },
    });
    const [home] = copyAppPages(
      [{ id: homeId, document }],
      'web',
      'mobile',
      new Map([[aboutId, copyId]]),
    );

    expect(
      home!.document.nodes.find((node) => node.id === 'title'),
    ).toMatchObject({
      links: {
        text: [
          'See ',
          { words: 'about', action: { type: 'navigate', pageId: copyId } },
          ' and more',
        ],
      },
    });
    expect(home!.notes).toContainEqual({
      nodeId: 'title',
      kind: 'droppedLink',
    });
  });

  it('copies pages into a phone frame and points links at the copies', () => {
    const copyIds = new Map([
      [homeId, '00000000-0000-4000-8000-00000000000a'],
      [aboutId, '00000000-0000-4000-8000-00000000000b'],
    ]);
    const [home] = copyAppPages(
      [{ id: homeId, document: desktopPage() }],
      'web',
      'mobile',
      copyIds,
    );

    expect(home!.id).toBe(copyIds.get(homeId));
    expect(home!.document.nodes[0]!.width).toEqual({
      mode: 'fixed',
      value: 393,
    });
    expect(
      home!.document.nodes.find((node) => node.id === 'title')!.action,
    ).toEqual({ type: 'navigate', pageId: copyIds.get(aboutId) });
    // The link to a page outside the app is dropped and reported.
    expect(
      home!.document.nodes.find((node) => node.id === 'note')!.action,
    ).toBeUndefined();
    expect(home!.notes).toEqual([{ nodeId: 'note', kind: 'droppedLink' }]);
  });

  it('reports what an override cannot express', () => {
    const original = desktopPage();
    // Phones add a border color the desktop page doesn't have, and a text
    // style can't be taken away again.
    original.nodes[4] = {
      ...original.nodes[4]!,
      overrides: {
        compact: { appearance: { textStyle: { token: 'tok_text_body' } } },
      },
    };
    const { notes } = rebasePage(original, 'expanded', 'compact');

    expect(notes).toEqual([{ nodeId: 'title', kind: 'sizeDifference' }]);
  });

  it('reports elements whose theme tokens the new app draws at other sizes', () => {
    const theme = starterTheme();
    const document = withPageFrame(createPageDocument(), 'desktop');
    const root = document.nodes[0] as Extract<PageNode, { type: 'rectangle' }>;
    const themed: PageDocument = {
      ...document,
      nodes: [
        {
          ...root,
          layout: { ...root.layout, gap: { token: 'tok_space_3xl' } },
        },
        {
          id: 'title',
          parentId: root.id,
          type: 'text',
          variant: 'heading',
          text: 'Hello',
          width: { mode: 'fill' },
          height: { mode: 'hug' },
          appearance: { textStyle: { token: 'tok_text_heading1' } },
        },
        {
          id: 'plain',
          parentId: root.id,
          type: 'text',
          variant: 'paragraph',
          text: 'Small print',
          width: { mode: 'fill' },
          height: { mode: 'hug' },
          appearance: { textStyle: { token: 'tok_text_small' } },
        },
      ],
    };
    const [copy] = copyAppPages(
      [{ id: homeId, document: themed }],
      'web',
      'mobile',
      new Map([[homeId, aboutId]]),
      theme,
    );

    // How each page draws on a phone, with the theme as it draws it there.
    const drawn = (page: PageDocument, base: 'expanded' | 'compact') => {
      const shown = adapts(page, 'compact', base)
        ? adaptTheme(theme, 'compact')
        : theme;
      const nodes = resolveDocument(page, 'compact', base, theme).nodes;

      return {
        heading: typography(nodes[1]!.appearance, shown).fontSize,
        gap:
          nodes[0]!.type === 'rectangle'
            ? spacingValue(nodes[0]!.layout.gap, shown)
            : undefined,
      };
    };

    expect(drawn(themed, 'expanded')).toEqual({ heading: 34, gap: 32 });
    expect(drawn(copy!.document, 'compact')).toEqual({ heading: 48, gap: 64 });
    // The references stay, so the copy follows later theme changes, and
    // the owner is told which elements changed size. Small text is too
    // small to shrink, so it is the same.
    expect(copy!.document.nodes[1]!.appearance?.textStyle).toEqual({
      token: 'tok_text_heading1',
    });
    expect(copy!.notes.filter((note) => note.kind === 'themeSize')).toEqual([
      { nodeId: root.id, kind: 'themeSize' },
      { nodeId: 'title', kind: 'themeSize' },
    ]);
  });

  it("keeps a combined shape's default paint where phones color it", () => {
    const document = withPageFrame(createPageDocument(), 'desktop');
    const root = document.nodes[0]!;
    const shaped: PageDocument = {
      ...document,
      nodes: [
        root,
        {
          id: 'shape',
          parentId: root.id,
          type: 'rectangle',
          text: '',
          isGroup: true,
          operation: 'union',
          width: { mode: 'fixed', value: 200 },
          height: { mode: 'fixed', value: 200 },
          layout: emptyLayout,
          appearance: { borderWidth: 2 },
          overrides: {
            compact: {
              appearance: { fill: '#ff0000', borderColor: '#00ff00' },
            },
          },
        },
      ],
    };
    const { document: copy, notes } = rebasePage(shaped, 'expanded', 'compact');
    const shape = copy.nodes[1]!;

    expect(shape.appearance).toMatchObject({
      fill: '#ff0000',
      borderColor: '#00ff00',
    });
    // Desktops keep the shape's own paint rather than a transparent one.
    expect(shape.overrides?.expanded?.appearance).toEqual({
      fill: '#e2e8f0',
      borderColor: '#0f172a',
    });
    expect(notes).toEqual([]);
  });

  it('keeps pages of the same kind of app as they are', () => {
    const original = desktopPage();

    expect(rebasePage(original, 'expanded', 'expanded').document).toBe(
      original,
    );
  });
});
