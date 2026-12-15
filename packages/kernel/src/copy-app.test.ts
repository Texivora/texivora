import { describe, expect, it } from 'vite-plus/test';
import { copyAppPages, rebasePage } from './copy-app';
import {
  createPageDocument,
  emptyLayout,
  type PageDocument,
  type PageNode,
  withPageFrame,
} from './pages';
import { resolveDocument, type SizeClass } from './size-classes';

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

  it('keeps pages of the same kind of app as they are', () => {
    const original = desktopPage();

    expect(rebasePage(original, 'expanded', 'expanded').document).toBe(
      original,
    );
  });
});
