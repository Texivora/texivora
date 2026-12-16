import {
  createPageDocument,
  emptyLayout,
  type PageDocument,
  type PageNode,
  pageDocument,
} from '@texivora/kernel';
import { describe, expect, it } from 'vite-plus/test';
import {
  assetDragType,
  readDraggedAsset,
} from '../src/routes/_studio/projects/-utils/asset-files';
import {
  addImage,
  imageSize,
} from '../src/routes/_studio/projects/-utils/layers';

const photo = {
  assetId: crypto.randomUUID(),
  name: 'Lake at dawn',
  width: 1600,
  height: 900,
};

/** A desktop page with free placement, holding a 300 pixel wide column. */
function page(): PageDocument {
  const document = createPageDocument();
  const root = document.nodes[0] as Extract<PageNode, { type: 'rectangle' }>;

  return {
    ...document,
    nodes: [
      { ...root, layout: emptyLayout },
      {
        id: 'column',
        parentId: root.id,
        type: 'rectangle',
        text: '',
        width: { mode: 'fixed', value: 300 },
        height: { mode: 'hug' },
        layout: { ...emptyLayout, direction: 'vertical' },
      },
    ],
  };
}

describe('placing library images', () => {
  it('starts an image at its own proportions, no larger than it fits', () => {
    expect(imageSize({ width: 200, height: 100 })).toEqual({
      width: 200,
      height: 100,
    });
    expect(imageSize(photo)).toEqual({ width: 480, height: 270 });
    expect(imageSize({ width: 600, height: 1200 })).toEqual({
      width: 240,
      height: 480,
    });
    expect(imageSize(photo, 300)).toEqual({ width: 300, height: 169 });
  });

  it('places an image where it was dropped on a free page', () => {
    const document = page();
    const { document: next, id } = addImage(document, 'root', photo, {
      x: 100,
      y: 50,
    });
    const image = next.nodes.find((node) => node.id === id)!;

    expect(pageDocument.safeParse(next).success).toBe(true);
    expect(image).toMatchObject({
      type: 'image',
      assetId: photo.assetId,
      alt: 'Lake at dawn',
      fit: 'cover',
      width: { mode: 'fixed', value: 480 },
      height: { mode: 'fixed', value: 270 },
      position: { x: 100, y: 50 },
    });
  });

  it('flows an image into a stack at the drop place, fitted to the stack', () => {
    const document = page();
    const first = addImage(document, 'column', photo, { x: 0, y: 0 });
    const second = addImage(first.document, 'column', photo, { x: 0, y: 0 }, 0);
    const children = second.document.nodes.filter(
      (node) => node.parentId === 'column',
    );

    expect(children.map((node) => node.id)).toEqual([second.id, first.id]);
    expect(children[0]).toMatchObject({
      width: { mode: 'fixed', value: 300 },
      height: { mode: 'fixed', value: 169 },
    });
    expect(children[0]!.position).toBeUndefined();
  });

  it("fits a new image inside a stack's padding and content column", () => {
    const document = page();
    const padded: PageDocument = {
      ...document,
      nodes: document.nodes.map((node) =>
        node.id === 'column' && node.type === 'rectangle'
          ? {
              ...node,
              layout: {
                ...node.layout,
                padding: { top: 0, right: 24, bottom: 0, left: 24 },
              },
            }
          : node,
      ),
    };
    const { document: next, id } = addImage(padded, 'column', photo, {
      x: 0,
      y: 0,
    });

    expect(next.nodes.find((node) => node.id === id)).toMatchObject({
      width: { mode: 'fixed', value: 252 },
      height: { mode: 'fixed', value: 142 },
    });
  });

  it('fits a new image to the width the canvas measured', () => {
    const { document: next, id } = addImage(
      page(),
      'root',
      photo,
      { x: 0, y: 0 },
      undefined,
      200,
    );

    expect(next.nodes.find((node) => node.id === id)).toMatchObject({
      width: { mode: 'fixed', value: 200 },
      height: { mode: 'fixed', value: 113 },
    });
  });
});

describe('dragging library images', () => {
  it('reads only a well-formed library image from drag data', () => {
    expect(assetDragType).toBe('application/x-texivora-asset');
    expect(readDraggedAsset(JSON.stringify(photo))).toEqual(photo);
    expect(readDraggedAsset('not json')).toBeUndefined();
    expect(
      readDraggedAsset(JSON.stringify({ ...photo, width: 0 })),
    ).toBeUndefined();
  });
});
