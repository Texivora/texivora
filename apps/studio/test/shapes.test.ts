import {
  createPageDocument,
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

function page() {
  const document = createPageDocument();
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
});
