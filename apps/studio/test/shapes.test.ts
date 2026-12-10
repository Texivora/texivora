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
  isShapeAction,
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
