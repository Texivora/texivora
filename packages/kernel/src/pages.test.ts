import { describe, expect, it } from 'vite-plus/test';
import { createPageDocument, pageDocument } from './pages';

const legacy = {
  version: 1,
  nodes: [
    {
      id: 'root',
      type: 'container',
      parentId: null,
      layout: 'vertical',
      gap: 'medium',
      padding: 'medium',
    },
    { id: 'old-button', type: 'button', parentId: 'root', label: 'Book now' },
    {
      id: 'old-text',
      type: 'text',
      parentId: 'root',
      text: 'Preserved',
      variant: 'heading',
    },
  ],
};

describe('positioned page documents', () => {
  it('leaves space for geometry when upgrading a legacy document near its size limit', () => {
    const document = {
      version: 1,
      nodes: [
        legacy.nodes[0],
        ...Array.from({ length: 30 }, (_, index) => ({
          id: `text-${index}`,
          type: 'text',
          parentId: 'root',
          text: 'a'.repeat(1950),
          variant: 'paragraph',
        })),
      ],
    };
    expect(
      new TextEncoder().encode(JSON.stringify(document)).byteLength,
    ).toBeLessThan(65536);
    const upgraded = pageDocument.parse(document);
    expect(upgraded.nodes).toHaveLength(31);
    expect(pageDocument.safeParse(upgraded).success).toBe(true);
  });

  it('upgrades legacy content without mutating the input and preserves hierarchy, labels and spacing', () => {
    const before = JSON.stringify(legacy);
    const document = pageDocument.parse(legacy);
    expect(document.version).toBe(2);
    expect(document.nodes[0]).toMatchObject({
      type: 'rectangle',
      layout: 'vertical',
      gap: { value: 16, unit: 'px' },
    });
    expect(document.nodes[1]).toMatchObject({
      id: 'old-button',
      parentId: 'root',
      type: 'rectangle',
      text: 'Book now',
    });
    expect(document.nodes[2]).toMatchObject({
      id: 'old-text',
      text: 'Preserved',
      variant: 'heading',
    });
    expect(JSON.stringify(legacy)).toBe(before);
  });

  it('creates free-positioned pages and validates numeric lengths without arbitrary CSS', () => {
    const document = createPageDocument();
    const root = document.nodes[0]!;
    expect(root).toMatchObject({ type: 'rectangle', layout: 'free' });
    expect(pageDocument.safeParse({ ...document, version: 9 }).success).toBe(
      false,
    );

    for (const unit of ['px', '%', 'rem', 'em', 'vw', 'vh']) {
      expect(
        pageDocument.safeParse({
          ...document,
          nodes: [{ ...root, width: { value: 37.5, unit } }],
        }).success,
      ).toBe(true);
    }

    for (const width of [
      { value: -1, unit: 'px' },
      { value: Infinity, unit: 'px' },
      { value: 0, unit: 'px' },
      { value: 10, unit: 'url(x)' },
    ]) {
      expect(
        pageDocument.safeParse({ ...document, nodes: [{ ...root, width }] })
          .success,
      ).toBe(false);
    }

    expect(
      pageDocument.safeParse({ ...document, script: 'execute()' }).success,
    ).toBe(false);
  });

  it('rejects duplicate IDs, missing parents, cycles, shape children and unbounded documents', () => {
    const document = createPageDocument();
    const root = document.nodes[0]!;
    const circle = {
      id: 'circle',
      type: 'circle',
      parentId: 'root',
      x: 12,
      y: 14,
      width: { value: 80, unit: 'px' },
      height: { value: 80, unit: 'px' },
    };
    expect(
      pageDocument.safeParse({ ...document, nodes: [root, circle] }).success,
    ).toBe(true);

    for (const nodes of [
      [root, root],
      [root, { ...circle, parentId: 'missing' }],
      [root, { ...root, id: 'cycle', parentId: 'cycle' }],
      [root, circle, { ...circle, id: 'child', parentId: 'circle' }],
      Array.from({ length: 15 }, (_, index) => ({
        ...root,
        id: `node-${index}`,
        parentId: index ? `node-${index - 1}` : null,
      })),
      [
        root,
        ...Array.from({ length: 100 }, (_, index) => ({
          ...circle,
          id: `child-${index}`,
        })),
      ],
      [
        root,
        ...Array.from({ length: 40 }, (_, index) => ({
          ...circle,
          id: `text-${index}`,
          type: 'text',
          text: '🌍'.repeat(900),
          variant: 'paragraph',
        })),
      ],
    ]) {
      expect(pageDocument.safeParse({ version: 2, nodes }).success).toBe(false);
    }
  });
});
