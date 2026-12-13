import {
  currentPageDocument,
  emptyLayout,
  type PageNode,
  placedGeometry,
} from '@texivora/kernel';
import { describe, expect, it } from 'vite-plus/test';
import {
  canCombine,
  clickTarget,
  combineLayers,
  fitCombinedShapes,
  isShapeAction,
  resizeCombinedShape,
} from '../src/routes/_studio/projects/-utils/shapes';
import { createFreePage } from './free-page';

function page() {
  const document = createFreePage();
  const nodes: PageNode[] = [
    {
      id: 'square',
      parentId: 'root',
      type: 'rectangle',
      layout: emptyLayout,
      text: '',
      appearance: { fill: '#ff0000' },
      ...placedGeometry({ x: 100, y: 100, width: 100, height: 100 }),
    },
    {
      id: 'circle',
      parentId: 'root',
      type: 'circle',
      ...placedGeometry({ x: 150, y: 150, width: 100, height: 100 }),
    },
    {
      id: 'text',
      parentId: 'root',
      type: 'text',
      text: 'Hi',
      variant: 'paragraph',
      ...placedGeometry({ x: 0, y: 0, width: 100, height: 40 }),
    },
  ];
  document.nodes.push(...nodes);

  return document;
}

const bounds = {
  root: { x: 0, y: 0, width: 1440, height: 1024 },
  square: { x: 100, y: 100, width: 100, height: 100 },
  circle: { x: 150, y: 150, width: 100, height: 100 },
  text: { x: 0, y: 0, width: 100, height: 40 },
};

describe('combineLayers', () => {
  it('only combines two or more shapes', () => {
    expect(canCombine(page(), ['square', 'circle'])).toBe(true);
    expect(canCombine(page(), ['square'])).toBe(false);
    expect(canCombine(page(), ['square', 'text'])).toBe(false);
  });

  it('wraps the shapes in a valid combined shape with the bottom fill', () => {
    const result = combineLayers(
      page(),
      ['circle', 'square'],
      'subtract',
      bounds,
    );
    const shape = result.document.nodes.find(
      (node) => node.id === result.ids[0],
    );

    expect(shape).toMatchObject({
      operation: 'subtract',
      isGroup: true,
      appearance: { fill: '#ff0000' },
      position: { x: 100, y: 100 },
      width: { mode: 'fixed', value: 150 },
    });
    expect(
      result.document.nodes.find((node) => node.id === 'circle'),
    ).toMatchObject({ parentId: shape!.id, position: { x: 50, y: 50 } });
    expect(currentPageDocument.safeParse(result.document).success).toBe(true);
  });

  it('recognises shape actions', () => {
    expect(isShapeAction('shape-exclude')).toBe(true);
    expect(isShapeAction('shape-merge')).toBe(false);
    expect(isShapeAction('group')).toBe(false);
  });
});

describe('combining across parents', () => {
  it('takes the bottom shape by paint order, not by document order', () => {
    const document = createFreePage();
    document.nodes.push(
      {
        id: 'lower',
        parentId: 'root',
        type: 'rectangle',
        layout: emptyLayout,
        text: '',
        isGroup: true,
        ...placedGeometry({ x: 0, y: 0, width: 300, height: 300 }),
      },
      {
        id: 'top',
        parentId: 'root',
        type: 'rectangle',
        layout: emptyLayout,
        text: '',
        appearance: { fill: '#0000ff' },
        ...placedGeometry({ x: 50, y: 50, width: 100, height: 100 }),
      },
      {
        id: 'inner',
        parentId: 'lower',
        type: 'rectangle',
        layout: emptyLayout,
        text: '',
        appearance: { fill: '#00ff00' },
        ...placedGeometry({ x: 0, y: 0, width: 100, height: 100 }),
      },
    );
    const { document: combined, ids } = combineLayers(
      document,
      ['top', 'inner'],
      'subtract',
      {
        root: { x: 0, y: 0, width: 1440, height: 1024 },
        lower: { x: 0, y: 0, width: 300, height: 300 },
        top: { x: 50, y: 50, width: 100, height: 100 },
        inner: { x: 0, y: 0, width: 100, height: 100 },
      },
    );
    const shape = combined.nodes.find((node) => node.id === ids[0])!;
    const operands = combined.nodes.filter((node) => node.parentId === ids[0]);

    expect(shape.type === 'rectangle' && shape.appearance?.fill).toBe(
      '#00ff00',
    );
    expect(operands.map((node) => node.id)).toEqual(['inner', 'top']);
  });
});

describe('clickTarget', () => {
  it('selects the whole combined shape until a shape inside is chosen', () => {
    const { document, ids } = combineLayers(
      page(),
      ['square', 'circle'],
      'subtract',
      bounds,
    );
    const shape = ids[0]!;

    expect(clickTarget(document, 'circle', [])).toBe(shape);
    expect(clickTarget(document, 'circle', [shape])).toBe(shape);
    expect(clickTarget(document, 'circle', ['square'])).toBe('circle');
    expect(clickTarget(document, 'text', [])).toBe('text');
  });

  it('opens nested combined shapes one level at a time', () => {
    const { document, ids } = combineLayers(
      page(),
      ['square', 'circle'],
      'subtract',
      bounds,
    );
    const inner = ids[0]!;
    const nested = {
      ...document,
      nodes: [
        ...document.nodes.map((node) =>
          node.id === inner ? { ...node, parentId: 'outer' } : node,
        ),
        {
          id: 'outer',
          parentId: 'root',
          type: 'rectangle' as const,
          layout: emptyLayout,
          text: '',
          isGroup: true,
          operation: 'union' as const,
          ...placedGeometry({ x: 0, y: 0, width: 300, height: 300 }),
        },
      ],
    };

    expect(clickTarget(nested, 'circle', [])).toBe('outer');
    expect(clickTarget(nested, 'circle', ['outer'])).toBe('outer');
    expect(clickTarget(nested, 'circle', [inner])).toBe(inner);
    expect(clickTarget(nested, 'circle', ['square'])).toBe('circle');
  });
});

describe('resizeCombinedShape', () => {
  it('scales operands and their anchored offsets, keeping siblings unchanged', () => {
    const combined = combineLayers(
      page(),
      ['square', 'circle'],
      'subtract',
      bounds,
    );
    const shape = combined.document.nodes.find(
      (node) => node.id === combined.ids[0],
    )!;
    const circle = combined.document.nodes.find(
      (node) => node.id === 'circle',
    )!;
    const document = {
      ...combined.document,
      nodes: combined.document.nodes.map((node) =>
        node.id === circle.id
          ? {
              ...node,
              width: { mode: 'relative' as const, percent: 50 },
              position: {
                mode: 'absolute' as const,
                x: 10,
                y: -5,
                horizontal: 'right' as const,
                vertical: 'center' as const,
              },
            }
          : node,
      ),
    };
    const result = resizeCombinedShape(document, {
      ...shape,
      width: { mode: 'fixed', value: 300 },
      height: { mode: 'fixed', value: 450 },
    });

    expect(result.nodes.find((node) => node.id === 'square')).toMatchObject({
      position: { x: 0, y: 0 },
      width: { mode: 'fixed', value: 200 },
      height: { mode: 'fixed', value: 300 },
    });
    expect(result.nodes.find((node) => node.id === 'circle')).toMatchObject({
      position: { x: 20, y: -15, horizontal: 'right', vertical: 'center' },
      width: { mode: 'relative', percent: 50 },
      height: { mode: 'fixed', value: 300 },
    });
    expect(result.nodes.find((node) => node.id === 'text')).toBe(
      document.nodes.find((node) => node.id === 'text'),
    );
    expect(currentPageDocument.safeParse(result).success).toBe(true);
    expect(document.nodes.find((node) => node.id === 'square')?.width).toEqual({
      mode: 'fixed',
      value: 100,
    });
  });

  it('scales nested combinations and preserves the outline when scaled back', () => {
    const combined = combineLayers(
      page(),
      ['square', 'circle'],
      'subtract',
      bounds,
    );
    const id = combined.ids[0]!;
    const nested = {
      ...combined.document,
      nodes: [
        ...combined.document.nodes.map((node) =>
          node.id === id ? { ...node, parentId: 'outer' } : node,
        ),
        {
          id: 'outer',
          parentId: 'root',
          type: 'rectangle' as const,
          layout: emptyLayout,
          text: '',
          isGroup: true,
          operation: 'union' as const,
          ...placedGeometry({ x: 0, y: 0, width: 300, height: 300 }),
        },
      ],
    };
    const outer = nested.nodes.find((node) => node.id === 'outer')!;
    const scaled = resizeCombinedShape(nested, {
      ...outer,
      width: { mode: 'fixed', value: 600 },
      height: { mode: 'fixed', value: 600 },
    });

    expect(scaled.nodes.find((node) => node.id === id)).toMatchObject({
      width: { mode: 'fixed', value: 300 },
      position: { x: 200, y: 200 },
    });
    expect(scaled.nodes.find((node) => node.id === 'circle')).toMatchObject({
      width: { mode: 'fixed', value: 200 },
      position: { x: 100, y: 100 },
    });
    expect(currentPageDocument.safeParse(scaled).success).toBe(true);
    expect(resizeCombinedShape(scaled, outer)).toEqual(nested);
  });
});

describe('fitCombinedShapes', () => {
  it('fits a combined shape to its outline without moving anything', () => {
    const { document, ids } = combineLayers(
      page(),
      ['square', 'circle'],
      'intersect',
      bounds,
    );
    const fitted = fitCombinedShapes(document);
    const shape = fitted.nodes.find((node) => node.id === ids[0])!;
    const square = fitted.nodes.find((node) => node.id === 'square')!;
    const circle = fitted.nodes.find((node) => node.id === 'circle')!;

    // Only the quarter of the circle inside the square is left.
    expect(shape.position).toMatchObject({ x: 150, y: 150 });
    expect(shape.width).toMatchObject({ mode: 'fixed' });
    expect(shape.width.mode === 'fixed' && shape.width.value).toBeCloseTo(50);
    expect(shape.height.mode === 'fixed' && shape.height.value).toBeCloseTo(50);
    expect(square.position).toMatchObject({ x: -50, y: -50 });
    expect(circle.position).toMatchObject({ x: 0, y: 0 });
    expect(currentPageDocument.safeParse(fitted).success).toBe(true);
    expect(fitCombinedShapes(fitted)).toBe(fitted);
  });

  it('keeps the size of parts sized relative to the shape', () => {
    const { document, ids } = combineLayers(
      page(),
      ['square', 'circle'],
      'union',
      bounds,
    );
    const relative = {
      ...document,
      nodes: document.nodes.map((node) => {
        if (node.id === 'square') {
          return { ...node, width: { mode: 'relative' as const, percent: 50 } };
        }

        if (node.id === 'circle') {
          return {
            ...node,
            width: { mode: 'fixed' as const, value: 10 },
            position: { ...node.position!, x: 0, y: 0 },
          };
        }

        return node;
      }),
    };
    const once = fitCombinedShapes(relative);
    const twice = fitCombinedShapes(once);
    const shape = once.nodes.find((node) => node.id === ids[0])!;
    const square = once.nodes.find((node) => node.id === 'square')!;

    // Half of the 150 px wide shape, kept once the box shrinks to it.
    expect(square.width).toEqual({ mode: 'fixed', value: 75 });
    expect(shape.width.mode === 'fixed' && shape.width.value).toBeCloseTo(75);
    expect(twice).toBe(once);
  });

  it('fits shapes laid out by a stack without giving them a position', () => {
    const { document, ids } = combineLayers(
      page(),
      ['square', 'circle'],
      'intersect',
      bounds,
    );
    const id = ids[0]!;
    const flowing = {
      ...document,
      nodes: document.nodes.map((node) => {
        if (node.id !== id) {
          return node;
        }

        const { position: _position, ...rest } = node;

        return rest;
      }),
    };
    const fitted = fitCombinedShapes(flowing);
    const shape = fitted.nodes.find((node) => node.id === id)!;

    expect(shape.position).toBeUndefined();
    expect(shape.width.mode === 'fixed' && shape.width.value).toBeCloseTo(50);
    expect(
      fitted.nodes.find((node) => node.id === 'square')?.position,
    ).toMatchObject({ x: -50, y: -50 });
  });
});
