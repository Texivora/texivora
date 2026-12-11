import { createPageDocument, placedGeometry } from '@texivora/kernel';
import { describe, expect, it } from 'vite-plus/test';
import {
  duplicateSelection,
  selectionRoots,
} from '../src/routes/_studio/projects/-utils/selection';

describe('canvas selection', () => {
  it('normalizes nested selections and duplicates each subtree once with new stable IDs', () => {
    const document = createPageDocument();
    const root = document.nodes[0]!;
    document.nodes.push({
      ...root,
      id: 'rectangle',
      parentId: 'root',
      ...placedGeometry({ x: 30, y: 40, width: 300, height: 200 }),
    });
    document.nodes.push({
      id: 'text',
      parentId: 'rectangle',
      type: 'text',
      ...placedGeometry({ x: 10, y: 20, width: 100, height: 40 }),
      text: 'Keep content',
      variant: 'paragraph',
    });
    expect(
      selectionRoots(document, ['root', 'rectangle', 'text']).map(
        (node) => node.id,
      ),
    ).toEqual(['rectangle']);
    const result = duplicateSelection(document, ['rectangle', 'text']);
    expect(result.document.nodes).toHaveLength(5);
    expect(result.ids).toHaveLength(1);
    const copy = result.document.nodes.find(
      (node) => node.id === result.ids[0],
    )!;
    expect(copy).toMatchObject({
      parentId: 'root',
      position: { x: 54, y: 64 },
    });
    expect(
      result.document.nodes.find((node) => node.parentId === copy.id),
    ).toMatchObject({
      type: 'text',
      text: 'Keep content',
      position: { x: 10, y: 20 },
    });
    expect(new Set(result.document.nodes.map((node) => node.id)).size).toBe(5);
    expect(document.nodes).toHaveLength(3);
  });
});
