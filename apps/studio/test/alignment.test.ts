import { createPageDocument, placedGeometry } from '@texivora/kernel';
import { describe, expect, it } from 'vite-plus/test';
import { arrangeLayers } from '../src/routes/_studio/projects/-utils/alignment';

function page() {
  const document = createPageDocument();
  const root = document.nodes[0]!;

  for (const [id, x, y] of [
    ['a', 100, 40],
    ['b', 300, 200],
    ['c', 700, 120],
  ] as const) {
    document.nodes.push({
      ...root,
      id,
      parentId: 'root',
      ...placedGeometry({ x, y, width: 100, height: 50 }),
    });
  }

  return document;
}

const bounds = {
  root: { x: 0, y: 0, width: 1440, height: 1024 },
  a: { x: 100, y: 40, width: 100, height: 50 },
  b: { x: 300, y: 200, width: 100, height: 50 },
  c: { x: 700, y: 120, width: 100, height: 50 },
};

function position(document: ReturnType<typeof page>, id: string) {
  return document.nodes.find((node) => node.id === id)!.position;
}

describe('arrangeLayers', () => {
  it('aligns one element to its parent, pinning it to the center', () => {
    const result = arrangeLayers(page(), ['a'], 'align-center', bounds);

    expect(position(result, 'a')).toMatchObject({
      x: 0,
      y: 40,
      horizontal: 'center',
    });
  });

  it('aligns several elements to the box around them', () => {
    const result = arrangeLayers(
      page(),
      ['a', 'b', 'c'],
      'align-bottom',
      bounds,
    );

    expect(['a', 'b', 'c'].map((id) => position(result, id)?.y)).toEqual([
      200, 200, 200,
    ]);
  });

  it('keeps anchors while aligning', () => {
    const document = page();
    const node = document.nodes.find((item) => item.id === 'a')!;
    node.position = { ...node.position!, horizontal: 'right', x: 1240 };
    const result = arrangeLayers(document, ['a'], 'align-right', bounds);

    expect(position(result, 'a')).toMatchObject({ horizontal: 'right', x: 0 });
  });

  it('spreads three or more elements evenly', () => {
    const result = arrangeLayers(
      page(),
      ['c', 'a', 'b'],
      'distribute-horizontal',
      bounds,
    );

    expect(['a', 'b', 'c'].map((id) => position(result, id)?.x)).toEqual([
      100, 400, 700,
    ]);
    expect(
      arrangeLayers(page(), ['a', 'b'], 'distribute-horizontal', bounds),
    ).toEqual(page());
  });
});
