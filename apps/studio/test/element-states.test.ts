import {
  type PageDocument,
  pageDocument,
  placedGeometry,
  resolveStateNode,
} from '@texivora/kernel';
import { describe, expect, it } from 'vite-plus/test';
import { changeLayoutDirection } from '../src/routes/_studio/projects/-utils/layers';
import { duplicateSelection } from '../src/routes/_studio/projects/-utils/selection';
import {
  editInElementState,
  previewElementState,
} from '../src/routes/_studio/projects/-utils/state-overrides';
import { createFreePage } from './free-page';

const loading = { owner: 'card', state: 'card-loading' };

/** A free card with a loading state and two placed children, beside a note. */
function fixture(): PageDocument {
  const document = createFreePage();
  const root = document.nodes[0]!;

  if (root.type !== 'rectangle') {
    throw new Error('A page starts with a rectangle.');
  }

  document.nodes.push(
    {
      ...root,
      id: 'card',
      parentId: 'root',
      ...placedGeometry({ x: 40, y: 40, width: 400, height: 300 }),
      states: [{ id: 'card-loading', kind: 'loading', name: 'Loading' }],
    },
    {
      ...root,
      id: 'first',
      parentId: 'card',
      ...placedGeometry({ x: 10, y: 10, width: 100, height: 50 }),
    },
    {
      ...root,
      id: 'second',
      parentId: 'card',
      ...placedGeometry({ x: 10, y: 80, width: 100, height: 50 }),
      showIn: { owner: 'card', states: ['card-loading'] },
    },
    {
      ...root,
      id: 'note',
      parentId: 'root',
      ...placedGeometry({ x: 500, y: 40, width: 100, height: 50 }),
    },
  );

  return document;
}

/** Edits the page as the Loading design shows it. */
function editLoading(
  source: PageDocument,
  change: (shown: PageDocument) => PageDocument,
) {
  const shown = previewElementState(source, loading);

  return editInElementState(source, source, shown, change(shown), loading);
}

describe('element states in Studio', () => {
  it('lets a state stack children that the base design places freely', () => {
    const source = fixture();
    const written = editLoading(source, (shown) =>
      changeLayoutDirection(shown, 'card', 'vertical', {
        card: { x: 40, y: 40, width: 400, height: 300 },
        first: { x: 50, y: 50, width: 100, height: 50 },
        second: { x: 50, y: 120, width: 100, height: 50 },
      }),
    );

    expect(written.error).toBeUndefined();
    expect(pageDocument.safeParse(written.document).success).toBe(true);
    const first = written.document!.nodes.find((node) => node.id === 'first')!;
    expect(first.position).toEqual(
      source.nodes.find((node) => node.id === 'first')!.position,
    );
    expect(first.stateOverrides?.['card-loading']).toEqual({ flow: true });
    const states = {
      active: new Map([
        [
          'card',
          { id: 'card-loading', kind: 'loading' as const, designed: true },
        ],
      ]),
      fallback: null,
    };
    expect(
      resolveStateNode(written.document!, first, states).position,
    ).toBeUndefined();
  });

  it('hides an element in a state only, and refuses changes outside the state', () => {
    const source = fixture();
    const hidden = editLoading(source, (shown) => ({
      ...shown,
      nodes: shown.nodes.map((node) =>
        node.id === 'first' ? { ...node, hidden: true } : node,
      ),
    }));
    const first = hidden.document!.nodes.find((node) => node.id === 'first')!;
    expect(first.hidden).toBeUndefined();
    expect(first.stateOverrides?.['card-loading']).toEqual({ hidden: true });

    const outside = editLoading(source, (shown) => ({
      ...shown,
      nodes: shown.nodes.map((node) =>
        node.id === 'note' ? { ...node, hidden: true } : node,
      ),
    }));
    expect(outside.error).toMatch(/Choose Automatic/);
  });

  it('keeps content shown only in a state when previewing it', () => {
    const source = fixture();
    const shown = previewElementState(source, loading);
    expect(shown.nodes.find((node) => node.id === 'second')!.hidden).toBe(
      undefined,
    );
  });

  it('gives a duplicated element its own states', () => {
    const source = fixture();
    const copied = duplicateSelection(source, ['card']);
    expect(pageDocument.safeParse(copied.document).success).toBe(true);
    const card = copied.document.nodes.find(
      (node) => node.id === copied.ids[0],
    )!;
    const state = card.states![0]!;
    expect(state.id).not.toBe('card-loading');
    const second = copied.document.nodes.find(
      (node) => node.parentId === card.id && node.showIn,
    )!;
    expect(second.showIn).toEqual({ owner: card.id, states: [state.id] });
  });
});
