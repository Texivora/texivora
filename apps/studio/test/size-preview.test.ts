import { createPageDocument, type PageDocument } from '@texivora/kernel';
import { describe, expect, it } from 'vite-plus/test';
import { previewDocument } from '../src/routes/_studio/projects/-utils/size-preview';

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
