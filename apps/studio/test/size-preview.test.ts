import {
  createPageDocument,
  makeComponent,
  type PageDocument,
} from '@texivora/kernel';
import { describe, expect, it } from 'vite-plus/test';
import {
  previewDocument,
  sizedCopies,
} from '../src/routes/_studio/projects/-utils/size-preview';

/** A desktop page with a note that is hidden on phones and narrower on tablets. */
function adaptedPage(): PageDocument {
  const page = createPageDocument();

  return {
    ...page,
    nodes: [
      ...page.nodes,
      {
        id: 'note',
        parentId: 'root',
        type: 'text',
        text: 'Hello',
        width: { mode: 'fixed', value: 600 },
        height: { mode: 'hug' },
        overrides: {
          medium: { width: { mode: 'fixed', value: 400 } },
          compact: { hidden: true },
        },
      } as PageDocument['nodes'][number],
    ],
  };
}

function node(document: PageDocument, id: string) {
  return document.nodes.find((item) => item.id === id)!;
}

describe('size class preview', () => {
  it('leaves the base class as designed', () => {
    const page = adaptedPage();

    expect(previewDocument(page, 'expanded', 'expanded')).toBe(page);
  });

  it('applies overrides and previews at the class width', () => {
    const tablet = previewDocument(adaptedPage(), 'medium', 'expanded');
    const phone = previewDocument(adaptedPage(), 'compact', 'expanded');

    expect(node(tablet, 'root').width).toEqual({ mode: 'fixed', value: 834 });
    expect(node(tablet, 'note').width).toEqual({ mode: 'fixed', value: 400 });
    expect(node(tablet, 'note').hidden).toBeUndefined();
    expect(node(phone, 'root').width).toEqual({ mode: 'fixed', value: 393 });
    expect(node(phone, 'note').hidden).toBe(true);
    // Phones start from the tablet layout.
    expect(node(phone, 'note').width).toEqual({ mode: 'fixed', value: 400 });
  });

  it('keeps a frame that already falls in the class', () => {
    const page = adaptedPage();
    const narrow = {
      ...page,
      nodes: page.nodes.map((item) =>
        item.parentId === null
          ? { ...item, width: { mode: 'fixed' as const, value: 700 } }
          : item,
      ),
    };

    expect(
      node(previewDocument(narrow, 'medium', 'expanded'), 'root').width,
    ).toEqual({ mode: 'fixed', value: 700 });
  });
});

describe('copies in a size class', () => {
  it('draw their contents as the class shown', () => {
    const made = makeComponent(adaptedPage(), 'note', {
      id: '00000000-0000-4000-8000-0000000000c1',
      name: 'Note',
      partId: '00000000-0000-4000-8000-000000000001',
    })!;
    // The main design hides its text on tablets.
    const component = {
      ...made.component,
      design: {
        ...made.component.design,
        nodes: made.component.design.nodes.map((item) =>
          item.id === 'note'
            ? { ...item, overrides: { medium: { hidden: true } } }
            : item,
        ),
      },
    };
    const tablet = previewDocument(made.page, 'medium', 'expanded');
    const drawn = sizedCopies(tablet, [component], 'medium', 'expanded');

    expect(node(drawn, 'note')).toMatchObject({
      width: { mode: 'fixed', value: 400 },
    });
    expect(node(drawn, 'note-note')).toMatchObject({ hidden: true });
    expect(node(drawn, 'note-note').overrides).toBeUndefined();
  });
});
