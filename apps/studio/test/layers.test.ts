import { createPageDocument, pageDocument } from '@texivora/kernel';
import { describe, expect, it } from 'vite-plus/test';
import {
  groupLayers,
  reorderLayer,
  ungroupLayers,
} from '../src/routes/_studio/projects/-utils/layers';

function fixture() {
  const document = createPageDocument();
  const root = document.nodes[0]!;
  document.nodes.push(
    {
      ...root,
      id: 'first',
      parentId: 'root',
      x: 100,
      y: 150,
      width: { value: 200, unit: 'px' },
      height: { value: 100, unit: 'px' },
    },
    {
      ...root,
      id: 'second',
      parentId: 'root',
      x: 350,
      y: 160,
      width: { value: 100, unit: 'px' },
      height: { value: 80, unit: 'px' },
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
      x: 100,
      y: 150,
      width: { value: 350 },
      height: { value: 100 },
    });
    expect(
      grouped.document.nodes.find((node) => node.id === 'second'),
    ).toMatchObject({ parentId: group.id, x: 250, y: 10 });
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
        x: 10,
        y: 10,
        width: { value: 80, unit: 'px' },
        height: { value: 20, unit: 'px' },
      },
      {
        ...root,
        id: 'button',
        parentId: card.id,
        x: 10,
        y: 50,
        width: { value: 60, unit: 'px' },
        height: { value: 30, unit: 'px' },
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

    expect(group).toMatchObject({ parentId: card.id, x: 10, y: 10 });
    expect(
      grouped.document.nodes.find((node) => node.id === 'button'),
    ).toMatchObject({ parentId: group.id, x: 0, y: 40 });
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
      x: 250,
      y: 10,
    });
    expect(reorderLayer(nested, 'first', 'second', 'inside', bounds)).toBe(
      nested,
    );
    expect(pageDocument.safeParse(nested).success).toBe(true);
  });
});
