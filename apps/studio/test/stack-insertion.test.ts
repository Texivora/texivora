import {
  createPageDocument,
  emptyLayout,
  type PageDocument,
  type PageNode,
  pageDocument,
  placedGeometry,
} from '@texivora/kernel';
import { describe, expect, it } from 'vite-plus/test';
import {
  inEdgeBand,
  insertionIndex,
  insertionLine,
} from '../src/routes/_studio/projects/-components/editor/canvas/geometry';
import {
  insertIntoStack,
  placeInFree,
} from '../src/routes/_studio/projects/-utils/layers';

function fixed(value: number) {
  return { mode: 'fixed' as const, value };
}

type Rectangle = Extract<PageNode, { type: 'rectangle' }>;

function card(id: string, parentId: string): Rectangle {
  return {
    id,
    parentId,
    type: 'rectangle',
    layout: emptyLayout,
    text: '',
    width: fixed(100),
    height: fixed(50),
  };
}

/** A page with a vertical stack holding a, b and c, and a free container. */
function fixture(): PageDocument {
  const document = createPageDocument();
  const root = document.nodes[0]!;

  return {
    ...document,
    nodes: [
      root,
      {
        ...card('stack', root.id),
        ...placedGeometry({ x: 0, y: 0, width: 400, height: 400 }),
        layout: { ...emptyLayout, direction: 'vertical' },
      },
      card('a', 'stack'),
      card('b', 'stack'),
      card('c', 'stack'),
      {
        ...card('free', root.id),
        ...placedGeometry({ x: 500, y: 0, width: 400, height: 400 }),
      },
      {
        ...card('loose', 'free'),
        ...placedGeometry({ x: 20, y: 30, width: 100, height: 50 }),
      },
    ],
  };
}

function order(document: PageDocument, parentId: string) {
  return document.nodes
    .filter((node) => node.parentId === parentId)
    .map((node) => node.id);
}

describe('stack insertion', () => {
  it('reorders within a stack without changing its layout', () => {
    const document = fixture();
    const moved = insertIntoStack(document, ['c'], 'stack', 0);

    expect(order(moved, 'stack')).toEqual(['c', 'a', 'b']);
    expect(moved.nodes.find((node) => node.id === 'stack')).toEqual(
      document.nodes.find((node) => node.id === 'stack'),
    );
    expect(pageDocument.safeParse(moved).success).toBe(true);
  });

  it('moves a placed element into a stack so it flows, keeping its size', () => {
    const moved = insertIntoStack(fixture(), ['loose'], 'stack', 1);
    const loose = moved.nodes.find((node) => node.id === 'loose')!;

    expect(order(moved, 'stack')).toEqual(['a', 'loose', 'b', 'c']);
    expect(loose.position).toBeUndefined();
    expect(loose.width).toEqual(fixed(100));
    expect(order(moved, 'free')).toEqual([]);
  });

  it('appends after the last child, and counts only flowing children', () => {
    const document = fixture();
    const withBadge: PageDocument = {
      ...document,
      nodes: [
        ...document.nodes,
        {
          ...card('badge', 'stack'),
          ...placedGeometry({ x: 0, y: 0, width: 20, height: 20 }),
        },
      ],
    };
    const moved = insertIntoStack(withBadge, ['loose'], 'stack', 3);

    expect(order(moved, 'stack')).toEqual(['a', 'b', 'c', 'badge', 'loose']);
  });

  it('keeps the relative order of several moved elements', () => {
    const moved = insertIntoStack(fixture(), ['a', 'b'], 'stack', 1);

    expect(order(moved, 'stack')).toEqual(['c', 'a', 'b']);
  });

  it('refuses free containers and moving a stack into itself', () => {
    const document = fixture();

    expect(insertIntoStack(document, ['a'], 'free', 0)).toBe(document);
    expect(insertIntoStack(document, ['stack'], 'stack', 0)).toBe(document);
  });

  it('fixes fill sizes when placing in a free container, keeping hug', () => {
    const placed = placeInFree(
      {
        ...card('a', 'free'),
        width: { mode: 'fill' },
        height: { mode: 'hug' },
      },
      { x: 10, y: 20, width: 120, height: 40 },
      { width: 400, height: 400 },
    );

    expect(placed.width).toEqual(fixed(120));
    expect(placed.height).toEqual({ mode: 'hug' });
    expect(placed.position).toMatchObject({ x: 10, y: 20 });
  });
});

describe('stack insertion geometry', () => {
  const column = [
    { left: 0, top: 0, width: 100, height: 50 },
    { left: 0, top: 60, width: 100, height: 50 },
  ];

  it('picks the gap nearest the pointer in a vertical stack', () => {
    expect(insertionIndex('vertical', column, { x: 50, y: 10 })).toBe(0);
    expect(insertionIndex('vertical', column, { x: 50, y: 40 })).toBe(1);
    expect(insertionIndex('vertical', column, { x: 50, y: 200 })).toBe(2);
  });

  it('picks the nearest row first in a wrapping horizontal stack', () => {
    const rows = [
      { left: 0, top: 0, width: 100, height: 50 },
      { left: 110, top: 0, width: 100, height: 50 },
      { left: 0, top: 60, width: 100, height: 50 },
    ];

    expect(insertionIndex('horizontal', rows, { x: 180, y: 20 })).toBe(2);
    expect(insertionIndex('horizontal', rows, { x: 20, y: 80 })).toBe(2);
    expect(insertionIndex('horizontal', rows, { x: 90, y: 80 })).toBe(3);
  });

  it('draws the line across the stack at the gap', () => {
    const content = { left: 0, top: 0, width: 300, height: 300 };

    expect(
      insertionLine('vertical', column, 1, content, { x: 0, y: 55 }),
    ).toEqual({ left: 0, top: 59, width: 300, height: 2 });
    expect(insertionLine('vertical', [], 0, content, { x: 0, y: 0 })).toEqual({
      left: 0,
      top: -1,
      width: 300,
      height: 2,
    });
  });

  it('gives drops near an edge to the parent', () => {
    const box = { left: 0, top: 0, width: 100, height: 100 };

    expect(inEdgeBand('vertical', box, { x: 50, y: 4 })).toBe(true);
    expect(inEdgeBand('vertical', box, { x: 50, y: 50 })).toBe(false);
    expect(inEdgeBand('horizontal', box, { x: 97, y: 50 })).toBe(true);
  });
});
