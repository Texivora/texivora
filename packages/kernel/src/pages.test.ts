import { describe, expect, it } from 'vite-plus/test';
import { createPageDocument, pageDocument } from './pages';

describe('page documents', () => {
  it('accepts the starter and rejects unknown versions, properties and node types', () => {
    const document = createPageDocument();
    expect(pageDocument.safeParse(document).success).toBe(true);
    expect(pageDocument.safeParse({ ...document, version: 2 }).success).toBe(
      false,
    );
    expect(
      pageDocument.safeParse({ ...document, script: 'execute()' }).success,
    ).toBe(false);
    expect(
      pageDocument.safeParse({
        ...document,
        nodes: [{ id: 'x', type: 'html', html: '<script />' }],
      }).success,
    ).toBe(false);
  });

  it('rejects duplicate IDs, missing parents, cycles, and children of text elements', () => {
    const document = createPageDocument();
    const root = document.nodes[0]!;
    expect(
      pageDocument.safeParse({ ...document, nodes: [root, root] }).success,
    ).toBe(false);
    const text = {
      id: 'text',
      type: 'text',
      parentId: 'missing',
      text: 'Hello',
      variant: 'paragraph',
    };
    expect(
      pageDocument.safeParse({ ...document, nodes: [root, text] }).success,
    ).toBe(false);
    expect(
      pageDocument.safeParse({
        ...document,
        nodes: [root, { ...root, id: 'cycle', parentId: 'cycle' }],
      }).success,
    ).toBe(false);
    expect(
      pageDocument.safeParse({
        ...document,
        nodes: [
          root,
          { ...text, parentId: 'root' },
          { ...text, id: 'child', parentId: 'text' },
        ],
      }).success,
    ).toBe(false);
  });

  it('bounds depth, element count and serialized UTF-8 size', () => {
    const root = createPageDocument().nodes[0]!;
    const nodes = Array.from({ length: 15 }, (_, index) => ({
      ...root,
      id: `node-${index}`,
      parentId: index ? `node-${index - 1}` : null,
    }));
    expect(pageDocument.safeParse({ version: 1, nodes }).success).toBe(false);
    expect(
      pageDocument.safeParse({
        version: 1,
        nodes: [
          root,
          ...Array.from({ length: 100 }, (_, index) => ({
            ...root,
            id: `child-${index}`,
            parentId: 'root',
          })),
        ],
      }).success,
    ).toBe(false);
    expect(
      pageDocument.safeParse({
        version: 1,
        nodes: [
          root,
          ...Array.from({ length: 20 }, (_, index) => ({
            id: `text-${index}`,
            type: 'text',
            parentId: 'root',
            text: '🌍'.repeat(900),
            variant: 'paragraph',
          })),
        ],
      }).success,
    ).toBe(false);
  });
});
