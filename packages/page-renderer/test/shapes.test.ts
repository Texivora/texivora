import {
  createPageDocument,
  emptyLayout,
  type PageDocument,
  type PageNode,
  placedGeometry,
} from '@texivora/kernel';
import paper from 'paper/dist/paper-core';
import { describe, expect, it } from 'vite-plus/test';
import { renderPage, shapePath } from '../src/index';

type Box = { x: number; y: number; width: number; height: number };

function rectangle(id: string, parentId: string, box: Box): PageNode {
  return {
    id,
    parentId,
    type: 'rectangle',
    layout: emptyLayout,
    text: '',
    ...placedGeometry(box),
  };
}

function page(
  operation: 'union' | 'subtract' | 'intersect' | 'exclude',
  children: PageNode[],
): PageDocument {
  const document = createPageDocument();
  document.nodes.push(
    {
      ...rectangle('shape', 'root', { x: 10, y: 10, width: 200, height: 100 }),
      isGroup: true,
      operation,
      appearance: { fill: '#ff0000' },
    } as PageNode,
    ...children,
  );

  return document;
}

/** The area a combined shape's outline covers. */
function area(document: PageDocument, id = 'shape') {
  return Math.abs(new paper.CompoundPath(shapePath(document, id)).area);
}

const left = rectangle('left', 'shape', {
  x: 0,
  y: 0,
  width: 100,
  height: 100,
});
const right = rectangle('right', 'shape', {
  x: 50,
  y: 0,
  width: 100,
  height: 100,
});

describe('shapePath', () => {
  it('joins overlapping shapes by each operation', () => {
    expect(area(page('union', [left, right]))).toBe(15000);
    expect(area(page('subtract', [left, right]))).toBe(5000);
    expect(area(page('intersect', [left, right]))).toBe(5000);
    expect(area(page('exclude', [left, right]))).toBe(10000);
  });

  it('cuts holes and keeps circles round', () => {
    const document = page('subtract', [
      { ...left, type: 'circle' } as PageNode,
      rectangle('hole', 'shape', { x: 40, y: 40, width: 20, height: 20 }),
    ]);
    const path = shapePath(document, 'shape');

    // The circle stays a curve and the hole is its own subpath.
    expect(path).toMatch(/c/);
    expect(path.match(/M/g)).toHaveLength(2);
    const exact = Math.PI * 50 * 50 - 400;
    expect(Math.abs(area(document) - exact) / exact).toBeLessThan(0.001);
  });

  it('follows anchors and nested combined shapes', () => {
    const nested = {
      ...rectangle('inner', 'shape', { x: 0, y: 0, width: 100, height: 100 }),
      isGroup: true,
      operation: 'union',
      position: {
        mode: 'absolute',
        x: 0,
        y: 0,
        horizontal: 'right',
        vertical: 'top',
      },
    } as PageNode;
    const document = page('union', [
      nested,
      rectangle('part', 'inner', { x: 0, y: 0, width: 10, height: 10 }),
    ]);

    // Pinned right in a 200 wide shape, the 100 wide inner shape starts at 100.
    const bounds = new paper.CompoundPath(shapePath(document, 'shape')).bounds;
    expect([bounds.x, bounds.y, bounds.width, bounds.height]).toEqual([
      100, 0, 10, 10,
    ]);
  });

  it('turns rotated shapes around their centers', () => {
    const square = rectangle('square', 'shape', {
      x: 50,
      y: 0,
      width: 100,
      height: 100,
    });
    const bounds = new paper.CompoundPath(
      shapePath(page('union', [{ ...square, rotation: 45 }]), 'shape'),
    ).bounds;
    const diagonal = 100 * Math.SQRT2;

    expect(bounds.width).toBeCloseTo(diagonal, 1);
    expect(bounds.x).toBeCloseTo(100 - diagonal / 2, 1);
  });

  it('has no outline for other elements', () => {
    expect(shapePath(page('union', [left]), 'left')).toBe('');
  });
});

it('publishes a combined shape as its outline only', () => {
  const { html, css } = renderPage(page('subtract', [left, right]));

  expect(html).toContain('<svg class="path" viewBox="0 0 200 100"');
  expect(html).toContain('d="M');
  expect(html).not.toContain('class="e2 shape"');
  expect(css).toContain('fill:#ff0000');
});

it('links a combined shape from its outline only', () => {
  const document = page('subtract', [left, right]);
  document.nodes[1] = {
    ...document.nodes[1]!,
    action: { type: 'openUrl', url: 'https://example.com' },
  };
  const { html, css } = renderPage(document);

  expect(html).toContain(
    '<a href="https://example.com" aria-label="Open link"><path',
  );
  expect(html).not.toContain('class="action"');
  expect(html).not.toContain('aria-hidden="true"><a');
  expect(css).toContain('.path a{pointer-events:visiblePainted');
});

it('sends links to a part of a combined shape to the whole shape', () => {
  const document = page('subtract', [{ ...left, name: 'Hero' }, right]);
  document.nodes.push({
    id: 'link',
    parentId: 'root',
    type: 'text',
    text: 'Go',
    variant: 'paragraph',
    action: { type: 'scrollTo', nodeId: 'right' },
    ...placedGeometry({ x: 0, y: 300, width: 100, height: 40 }),
  });
  const { html } = renderPage(document);
  const target = /href="#([^"]+)"/.exec(html)?.[1];

  expect(target).toBe('node-shape');
  expect(html).toContain(`id="${target}"`);
  expect(html).not.toContain('id="hero"');
});
