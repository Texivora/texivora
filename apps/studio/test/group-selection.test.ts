import {
  createPageDocument,
  type PageNode,
  placedGeometry,
} from '@texivora/kernel';
import { describe, expect, it } from 'vite-plus/test';
import {
  clickTarget,
  enterTarget,
} from '../src/routes/_studio/projects/-utils/shapes';

// root > outer (group) > inner (group) > deep
//      > outer > sibling
//      > loose
function groupedDocument() {
  const document = createPageDocument();
  const root = document.nodes[0]!;

  if (root.type !== 'rectangle') {
    throw new Error('The page root is a rectangle.');
  }

  const group = (id: string, parentId: string): PageNode => ({
    ...root,
    id,
    parentId,
    isGroup: true,
  });
  const text = (id: string, parentId: string): PageNode => ({
    id,
    parentId,
    type: 'text',
    ...placedGeometry({ x: 0, y: 0, width: 100, height: 40 }),
    text: id,
    variant: 'paragraph',
  });
  document.nodes.push(
    group('outer', 'root'),
    group('inner', 'outer'),
    text('deep', 'inner'),
    text('sibling', 'outer'),
    text('loose', 'root'),
  );

  return document;
}

describe('group selection', () => {
  const document = groupedDocument();

  it('selects the outermost group around a clicked element', () => {
    expect(clickTarget(document, 'deep', [])).toBe('outer');
    expect(clickTarget(document, 'sibling', ['root'])).toBe('outer');
    expect(clickTarget(document, 'loose', [])).toBe('loose');
    expect(clickTarget(document, 'root', ['deep'])).toBe('root');
  });

  it('keeps a selected group selected when it is clicked again', () => {
    expect(clickTarget(document, 'deep', ['outer'])).toBe('outer');
  });

  it('enters one level at a time on double-click', () => {
    expect(enterTarget(document, 'deep', ['outer'])).toBe('inner');
    expect(enterTarget(document, 'deep', ['inner'])).toBe('deep');
    expect(enterTarget(document, 'deep', ['deep'])).toBeUndefined();
    // Only a group around the element can be entered.
    expect(enterTarget(document, 'loose', ['outer'])).toBeUndefined();
    // It steps in from what a click selects, so it works before the
    // selection from the first click has reached the URL.
    expect(enterTarget(document, 'deep', ['root'])).toBe('inner');
  });

  it('stays at the entered level for siblings and leaves it outside', () => {
    expect(clickTarget(document, 'deep', ['sibling'])).toBe('inner');
    expect(clickTarget(document, 'sibling', ['inner'])).toBe('sibling');
    expect(clickTarget(document, 'deep', ['inner'])).toBe('inner');
    expect(clickTarget(document, 'sibling', ['deep'])).toBe('sibling');
    expect(clickTarget(document, 'loose', ['deep'])).toBe('loose');
    expect(clickTarget(document, 'deep', ['loose'])).toBe('outer');
  });
});
