import {
  createPageDocument,
  emptyLayout,
  type PageDocument,
  type PageNode,
  pageDocument,
  placedGeometry,
} from '@texivora/kernel';
import { renderPage } from '@texivora/page-renderer';
import { describe, expect, it } from 'vite-plus/test';
import {
  gapAreas,
  inEdgeBand,
  insertionIndex,
  insertionLine,
} from '../src/routes/_studio/projects/-components/editor/canvas/geometry';
import {
  addElement,
  changeLayoutDirection,
  insertIntoStack,
  moveInFlow,
  placeInFree,
  stretchChildren,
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

  it('finds the gaps between flowing children for the spacing overlay', () => {
    const content = { left: 0, top: 0, width: 300, height: 300 };

    expect(gapAreas('vertical', column, content)).toEqual([
      { left: 0, top: 50, width: 300, height: 10 },
    ]);
    expect(
      gapAreas(
        'horizontal',
        [
          { left: 0, top: 0, width: 100, height: 50 },
          { left: 110, top: 0, width: 100, height: 40 },
          { left: 0, top: 60, width: 100, height: 50 },
        ],
        content,
      ),
    ).toEqual([
      { left: 100, top: 0, width: 10, height: 50 },
      { left: 0, top: 50, width: 300, height: 10 },
    ]);
    // Children that touch leave nothing to shade.
    expect(
      gapAreas('vertical', [column[0]!, { ...column[1]!, top: 50 }], content),
    ).toEqual([]);
  });
});

describe('stacks from free containers and new elements', () => {
  it('stacks a free container in the order its children sit', () => {
    const document = fixture();
    const free: PageDocument = {
      ...document,
      nodes: [
        ...document.nodes,
        {
          ...card('upper', 'free'),
          ...placedGeometry({ x: 200, y: 10, width: 100, height: 50 }),
        },
      ],
    };
    const bounds = {
      free: { x: 500, y: 0, width: 400, height: 400 },
      loose: { x: 520, y: 30, width: 100, height: 50 },
      upper: { x: 700, y: 10, width: 100, height: 50 },
    };

    expect(
      order(changeLayoutDirection(free, 'free', 'vertical', bounds), 'free'),
    ).toEqual(['upper', 'loose']);
    expect(
      order(changeLayoutDirection(free, 'free', 'horizontal', bounds), 'free'),
    ).toEqual(['loose', 'upper']);
  });

  it('keeps absolute children pinned when a stack turns', () => {
    const document = fixture();
    const pinned = {
      ...placedGeometry({ x: 10, y: 10, width: 20, height: 20 }).position,
      horizontal: 'right' as const,
    };
    const withBadge: PageDocument = {
      ...document,
      nodes: [
        ...document.nodes,
        { ...card('badge', 'stack'), position: pinned },
      ],
    };
    const turned = changeLayoutDirection(withBadge, 'stack', 'horizontal', {});

    expect(turned.nodes.find((node) => node.id === 'badge')?.position).toEqual(
      pinned,
    );
    expect(order(turned, 'stack')).toEqual(['a', 'b', 'c', 'badge']);
  });

  it('sizes new elements to fit a vertical stack and inserts them in place', () => {
    const result = addElement(
      fixture(),
      'stack',
      'text',
      { x: 0, y: 0, width: 240, height: 64 },
      1,
    );
    const text = result.document.nodes.find((node) => node.id === result.id)!;

    expect(order(result.document, 'stack')).toEqual(['a', result.id, 'b', 'c']);
    expect(text.width).toEqual({ mode: 'fill' });
    expect(text.height).toEqual({ mode: 'hug' });
    expect(text.position).toBeUndefined();
    expect(pageDocument.safeParse(result.document).success).toBe(true);
  });

  it('fills the height of a horizontal stack and keeps drawn widths', () => {
    const document = fixture();
    const horizontal: PageDocument = {
      ...document,
      nodes: document.nodes.map((node) =>
        node.id === 'stack' && node.type === 'rectangle'
          ? { ...node, layout: { ...node.layout, direction: 'horizontal' } }
          : node,
      ),
    };
    const result = addElement(horizontal, 'stack', 'rectangle', {
      x: 0,
      y: 0,
      width: 120,
      height: 60,
    });
    const added = result.document.nodes.find((node) => node.id === result.id)!;

    expect(order(result.document, 'stack').at(-1)).toBe(result.id);
    expect(added.width).toEqual(fixed(120));
    expect(added.height).toEqual({ mode: 'fill' });
  });
});

describe('keyboard reordering', () => {
  it('moves a flowing child one place along its stack only', () => {
    const document = fixture();

    expect(order(moveInFlow(document, 'b', 'vertical', -1), 'stack')).toEqual([
      'b',
      'a',
      'c',
    ]);
    expect(order(moveInFlow(document, 'b', 'vertical', 1), 'stack')).toEqual([
      'a',
      'c',
      'b',
    ]);
    expect(moveInFlow(document, 'a', 'vertical', -1)).toBe(document);
    expect(moveInFlow(document, 'b', 'horizontal', 1)).toBe(document);
    expect(moveInFlow(document, 'loose', 'vertical', 1)).toBe(document);
  });
});

describe('publishing an edited stack', () => {
  it('publishes the flow and the absolute child that Studio shows', () => {
    const moved = insertIntoStack(fixture(), ['loose'], 'stack', 1);
    const badge = placeInFree(
      moved.nodes.find((node) => node.id === 'c')!,
      { x: 340, y: 10, width: 50, height: 20 },
      { width: 400, height: 400 },
    );
    const document = {
      ...moved,
      nodes: moved.nodes.map((node) => (node.id === 'c' ? badge : node)),
    };
    const rules = renderPage(document).css.split('\n');
    const rule = (kind: 'c' | 'e', id: string) =>
      rules.find((line) =>
        line.startsWith(
          `.${kind}${document.nodes.findIndex((node) => node.id === id)}{`,
        ),
      );

    expect(rule('c', 'stack')).toContain('flex-direction:column');
    expect(rule('e', 'loose')).toContain('position:relative');
    expect(rule('e', 'c')).toContain('position:absolute');
    // Placed near the right edge, it is pinned there.
    expect(rule('e', 'c')).toContain('right:10px');
  });
});

describe('stretching children', () => {
  it('fills flowing children across the stack, and fixes them again', () => {
    const document = fixture();
    const withShapes: PageDocument = {
      ...document,
      nodes: [
        ...document.nodes,
        {
          id: 'dot',
          parentId: 'stack',
          type: 'circle',
          width: fixed(100),
          height: fixed(100),
        },
        {
          ...card('badge', 'stack'),
          ...placedGeometry({ x: 0, y: 0, width: 20, height: 20 }),
        },
      ],
    };
    const find = (result: PageDocument, id: string) =>
      result.nodes.find((node) => node.id === id)!;
    const stretched = stretchChildren(withShapes, 'stack', true, {});

    expect(find(stretched, 'stack')).toMatchObject({
      layout: { align: 'stretch' },
    });
    expect(find(stretched, 'a').width).toEqual({ mode: 'fill' });
    expect(find(stretched, 'a').height).toEqual(fixed(50));
    expect(find(stretched, 'dot').width).toEqual(fixed(100));
    expect(find(stretched, 'badge').width).toEqual(fixed(20));
    expect(pageDocument.safeParse(stretched).success).toBe(true);

    const fixedAgain = stretchChildren(stretched, 'stack', false, {
      a: { x: 0, y: 0, width: 400, height: 50 },
    });

    expect(find(fixedAgain, 'stack')).toMatchObject({
      layout: { align: 'start' },
    });
    expect(find(fixedAgain, 'a').width).toEqual(fixed(400));
  });
});
