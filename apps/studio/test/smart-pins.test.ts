import { describe, expect, it } from 'vite-plus/test';
import {
  addElement,
  inferredHorizontalPin,
  positionAt,
} from '../src/routes/_studio/projects/-utils/layers';
import { createFreePage } from './free-page';

const page = { width: 1440, height: 1024 };

describe('smart pins', () => {
  it('pins centered elements to the center', () => {
    expect(
      inferredHorizontalPin(
        'left',
        { x: 620, y: 0, width: 200, height: 50 },
        1440,
      ),
    ).toBe('center');
    // Within a few pixels counts, as drawing by hand rarely lands exactly.
    expect(
      inferredHorizontalPin(
        undefined,
        { x: 626, y: 0, width: 200, height: 50 },
        1440,
      ),
    ).toBe('center');
  });

  it('pins elements near the right edge to the right', () => {
    expect(
      inferredHorizontalPin(
        'left',
        { x: 1200, y: 0, width: 200, height: 50 },
        1440,
      ),
    ).toBe('right');
  });

  it('pins elements spanning the width to both sides', () => {
    expect(
      inferredHorizontalPin(
        'left',
        { x: 40, y: 0, width: 1360, height: 50 },
        1440,
      ),
    ).toBe('stretch');
  });

  it('keeps the left pin elsewhere and a pin the owner chose', () => {
    expect(
      inferredHorizontalPin(
        'left',
        { x: 100, y: 0, width: 200, height: 50 },
        1440,
      ),
    ).toBe('left');
    expect(
      inferredHorizontalPin(
        'right',
        { x: 620, y: 0, width: 200, height: 50 },
        1440,
      ),
    ).toBe('right');
  });

  it('places a moved element exactly on the center', () => {
    const document = createFreePage();
    const added = addElement(document, 'root', 'rectangle', {
      x: 100,
      y: 100,
      width: 200,
      height: 100,
    });
    const node = added.document.nodes.find((item) => item.id === added.id)!;

    expect(node.position).toMatchObject({ horizontal: 'left', x: 100 });
    expect(
      positionAt(node, { x: 623, y: 100, width: 200, height: 100 }, page)
        .position,
    ).toMatchObject({ horizontal: 'center', x: 0, y: 100 });
  });

  it('pins a new element drawn in the center of the page', () => {
    const document = createFreePage();
    const added = addElement(document, 'root', 'text', {
      x: 600,
      y: 300,
      width: 240,
      height: 64,
    });

    expect(
      added.document.nodes.find((item) => item.id === added.id)!.position,
    ).toMatchObject({ horizontal: 'center', x: 0, y: 300 });
  });

  it('pins to the center of the page content column', () => {
    const document = createFreePage();
    const root = document.nodes[0]!;

    if (root.type === 'rectangle') {
      root.layout = { ...root.layout, contentWidth: 1200 };
    }

    // Centered in the 1200 pixel column, not the 1440 pixel frame.
    const added = addElement(document, 'root', 'rectangle', {
      x: 500,
      y: 100,
      width: 200,
      height: 100,
    });
    const node = added.document.nodes.find((item) => item.id === added.id)!;

    expect(node.position).toMatchObject({ horizontal: 'center', x: 0 });
  });
});
