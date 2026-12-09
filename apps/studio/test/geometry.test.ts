import { createPageDocument } from '@texivora/kernel';
import { contentHeight } from '@texivora/page-renderer';
import { describe, expect, it } from 'vite-plus/test';
import {
  constrainMovement,
  drawBox,
  resizeBox,
  snapMovement,
} from '../src/routes/_studio/projects/-components/editor/canvas/geometry';

describe('canvas geometry', () => {
  it('grows page height past the initial viewport while retaining a fixed-height option', () => {
    const document = createPageDocument();
    const root = document.nodes[0]!;
    document.nodes.push({
      ...root,
      id: 'footer',
      parentId: root.id,
      y: 2400,
      height: { value: 200, unit: 'px' },
    });
    expect(contentHeight(document, root.id)).toBe(2600);
    document.nodes[0] = {
      ...root,
      type: 'rectangle',
      layout: 'free',
      gap: { value: 0, unit: 'px' },
      padding: { value: 0, unit: 'px' },
      text: '',
      sizing: 'fixed',
    };
    expect(contentHeight(document, root.id)).toBe(800);
  });
  it('snaps aligned edges while permitting overlap', () => {
    const result = snapMovement(
      { left: 0, top: 0, right: 1000, bottom: 1000 },
      [{ left: 100, top: 100, width: 80, height: 80 }],
      [{ left: 250, top: 250, width: 80, height: 80 }],
      { x: 148, y: 151 },
    );
    expect(result).toMatchObject({
      x: 150,
      y: 150,
      guides: { x: 250, y: 250 },
    });
  });
  it('clamps group movement against the page without changing relative positions', () => {
    const bounds = { left: 20, top: 30, right: 420, bottom: 330 };
    const nodes = [
      { left: 60, top: 80, width: 80, height: 50 },
      { left: 240, top: 100, width: 100, height: 80 },
    ];
    expect(constrainMovement(bounds, nodes, { x: 200, y: 200 })).toEqual({
      x: 80,
      y: 150,
    });
    expect(constrainMovement(bounds, nodes, { x: -200, y: -200 })).toEqual({
      x: -40,
      y: -50,
    });
    expect(constrainMovement(bounds, nodes, { x: 10, y: 20 })).toEqual({
      x: 10,
      y: 20,
    });
  });
  it('draws in reverse directions and constrains circles and tiny gestures', () => {
    expect(drawBox({ x: 100, y: 80 }, { x: 40, y: 30 }, false)).toEqual({
      x: 40,
      y: 30,
      width: 60,
      height: 50,
    });
    expect(drawBox({ x: 20, y: 30 }, { x: 100, y: 50 }, true)).toEqual({
      x: 20,
      y: 30,
      width: 80,
      height: 80,
    });
    expect(drawBox({ x: 0, y: 0 }, { x: 0, y: 0 }, false).width).toBe(4);
  });

  it('resizes from opposing corners and bounds inverted or enormous dimensions', () => {
    const box = { x: 100, y: 100, width: 200, height: 100 };
    expect(resizeBox(box, 50, 20, 'nw', false)).toEqual({
      x: 150,
      y: 120,
      width: 150,
      height: 80,
    });
    expect(resizeBox(box, -500, -500, 'se', false)).toMatchObject({
      width: 4,
      height: 4,
    });
    expect(resizeBox(box, 20000, 0, 'e', false).width).toBe(10000);
  });
});
