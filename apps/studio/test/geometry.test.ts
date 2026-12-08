import { describe, expect, it } from 'vite-plus/test';
import {
  drawBox,
  resizeBox,
} from '../src/routes/_studio/projects/-components/editor/canvas/geometry';

describe('canvas geometry', () => {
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
