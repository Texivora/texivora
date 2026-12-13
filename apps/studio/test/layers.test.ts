import { pageDocument, placedGeometry } from '@texivora/kernel';
import { describe, expect, it } from 'vite-plus/test';
import {
  changeLayoutDirection,
  groupLayers,
  reorderLayer,
  ungroupLayers,
} from '../src/routes/_studio/projects/-utils/layers';
import { createFreePage } from './free-page';

function fixture() {
  const document = createFreePage();
  const root = document.nodes[0]!;
  document.nodes.push(
    {
      ...root,
      id: 'first',
      parentId: 'root',
      ...placedGeometry({ x: 100, y: 150, width: 200, height: 100 }),
    },
    {
      ...root,
      id: 'second',
      parentId: 'root',
      ...placedGeometry({ x: 350, y: 160, width: 100, height: 80 }),
    },
  );

  return {
    document,
    bounds: {
      root: { x: 0, y: 0, width: 1200, height: 800 },
      first: { x: 100, y: 150, width: 200, height: 100 },
      second: { x: 350, y: 160, width: 100, height: 80 },
    },
  };
}

describe('builder layers', () => {
  it('groups measured geometry and restores it when ungrouped without losing styles', () => {
    const { document, bounds } = fixture();
    const before = JSON.stringify(document);
    const grouped = groupLayers(document, ['first', 'second'], bounds);
    const group = grouped.document.nodes.find(
      (node) => node.id === grouped.ids[0],
    )!;
    expect(group).toMatchObject({
      type: 'rectangle',
      isGroup: true,
      position: { x: 100, y: 150 },
      width: { mode: 'fixed', value: 350 },
      height: { mode: 'fixed', value: 100 },
    });
    expect(
      grouped.document.nodes.find((node) => node.id === 'second'),
    ).toMatchObject({ parentId: group.id, position: { x: 250, y: 10 } });
    expect(pageDocument.safeParse(grouped.document).success).toBe(true);
    expect(JSON.stringify(document)).toBe(before);
    const ungrouped = ungroupLayers(grouped.document, [group.id], {
      ...bounds,
      [group.id]: { x: 100, y: 150, width: 350, height: 100 },
    });
    expect(ungrouped.document).toEqual(document);
    expect(ungrouped.ids).toEqual(['first', 'second']);
  });

  it('keeps a group inside the card that contains its selection', () => {
    const { document, bounds } = fixture();
    const card = document.nodes.find((node) => node.id === 'first')!;
    const root = document.nodes[0]!;
    document.nodes.push(
      {
        ...root,
        id: 'title',
        parentId: card.id,
        ...placedGeometry({ x: 10, y: 10, width: 80, height: 20 }),
      },
      {
        ...root,
        id: 'button',
        parentId: card.id,
        ...placedGeometry({ x: 10, y: 50, width: 60, height: 30 }),
      },
    );
    const grouped = groupLayers(document, ['title', 'button'], {
      ...bounds,
      title: { x: 110, y: 160, width: 80, height: 20 },
      button: { x: 110, y: 200, width: 60, height: 30 },
    });
    const group = grouped.document.nodes.find(
      (node) => node.id === grouped.ids[0],
    )!;

    expect(group).toMatchObject({
      parentId: card.id,
      position: { x: 10, y: 10 },
    });
    expect(
      grouped.document.nodes.find((node) => node.id === 'button'),
    ).toMatchObject({ parentId: group.id, position: { x: 0, y: 40 } });
    expect(pageDocument.safeParse(grouped.document).success).toBe(true);
  });

  it('reorders the same array used for stacking and rejects circular reparenting', () => {
    const { document, bounds } = fixture();
    const moved = reorderLayer(document, 'second', 'first', 'before', bounds);
    expect(moved.nodes.map((node) => node.id)).toEqual([
      'root',
      'second',
      'first',
    ]);
    const nested = reorderLayer(document, 'second', 'first', 'inside', bounds);
    expect(nested.nodes.find((node) => node.id === 'second')).toMatchObject({
      parentId: 'first',
      position: { x: 250, y: 10 },
    });
    expect(reorderLayer(nested, 'first', 'second', 'inside', bounds)).toBe(
      nested,
    );
    expect(pageDocument.safeParse(nested).success).toBe(true);
  });

  it('frees stack children when stacking and places them when freed', () => {
    const { document, bounds } = fixture();
    const stacked = changeLayoutDirection(document, 'root', 'vertical', bounds);

    expect(stacked.nodes[0]).toMatchObject({
      layout: { direction: 'vertical' },
    });
    expect(stacked.nodes.slice(1).map((node) => node.position)).toEqual([
      undefined,
      undefined,
    ]);
    expect(pageDocument.safeParse(stacked).success).toBe(true);

    const freed = changeLayoutDirection(stacked, 'root', 'free', {
      ...bounds,
      first: { x: 0, y: 0, width: 200, height: 100 },
      second: { x: 0, y: 100, width: 100, height: 80 },
    });

    expect(freed.nodes.find((node) => node.id === 'second')).toMatchObject({
      position: { x: 0, y: 100 },
      width: { mode: 'fixed', value: 100 },
    });
    expect(changeLayoutDirection(freed, 'root', 'free', bounds)).toBe(freed);
  });
});
