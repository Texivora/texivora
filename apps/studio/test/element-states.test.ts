import {
  type PageDocument,
  pageDocument,
  placedGeometry,
  resolveStateNode,
  stateConditionFromTree,
} from '@texivora/kernel';
import { describe, expect, it } from 'vite-plus/test';
import { changeLayoutDirection } from '../src/routes/_studio/projects/-utils/layers';
import { duplicateSelection } from '../src/routes/_studio/projects/-utils/selection';
import {
  designAutomaticState,
  editInAutomaticState,
  editInElementState,
  previewElementState,
  stateChoiceKey,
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

  it('designs a state shown automatically on its first edit', () => {
    const source = fixture();
    const note = source.nodes.find((node) => node.id === 'note')!;
    note.states = [
      {
        id: 'note-custom',
        kind: 'custom',
        name: 'Custom',
        condition: stateConditionFromTree({ type: 'value', value: false })
          .data!,
      },
    ];
    const { document, preview } = designAutomaticState(source, note, 'error');
    const designed = document.nodes.find((node) => node.id === 'note')!;
    expect(designed.states?.map((state) => state.kind)).toEqual([
      'error',
      'custom',
    ]);
    expect(designed.states?.[0]).toMatchObject({
      id: preview.state,
      name: 'Error',
    });
    expect(stateChoiceKey(designed.states!, preview.state)).toBe('error');
    expect(stateChoiceKey(designed.states!, 'note-custom')).toBe('note-custom');

    // The form edits the page as shown, which has no design yet.
    const hidden = editInAutomaticState(
      source,
      source,
      source,
      {
        ...source,
        nodes: source.nodes.map((node) =>
          node.id === 'note' ? { ...node, hidden: true } : node,
        ),
      },
      note,
      'error',
    );
    expect(pageDocument.safeParse(hidden.document).success).toBe(true);
    const written = hidden.document!.nodes.find((node) => node.id === 'note')!;
    const added = written.states!.find((state) => state.kind === 'error')!;
    expect(written.hidden).toBeUndefined();
    expect(written.stateOverrides?.[added.id]).toEqual({ hidden: true });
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
