import { describe, expect, it } from 'vite-plus/test';
import { withHidden, withoutHidden } from './hidden-elements';
import { createPageDocument, type PageDocument, type PageNode } from './pages';

const root = createPageDocument().nodes[0]!;

function box(id: string, parentId = root.id) {
  return { ...root, id, parentId } as PageNode;
}

function page(...nodes: PageNode[]): PageDocument {
  return { ...createPageDocument(), nodes: [root, ...nodes] };
}

/** The order of the elements inside another one. */
function inside(document: PageDocument | undefined, id = root.id) {
  return document?.nodes
    .filter(({ parentId }) => parentId === id)
    .map((node) => node.id);
}

const before = page(
  box('hero'),
  box('prices'),
  box('table', 'prices'),
  box('footer'),
);
const hidden = ['prices'];

describe('elements that someone cannot see', () => {
  it('are left out with everything inside them, and come back the same', () => {
    const shown = withoutHidden(before, hidden);

    expect(shown.nodes.map(({ id }) => id)).toEqual([
      root.id,
      'hero',
      'footer',
    ]);
    expect(withHidden(before, shown, hidden)).toEqual(before);
  });

  it.each([
    [
      'more is added',
      ['hero', 'new', 'footer'],
      ['hero', 'prices', 'new', 'footer'],
    ],
    ['the one before it goes', ['footer'], ['prices', 'footer']],
    [
      'the others change places',
      ['footer', 'hero'],
      ['footer', 'hero', 'prices'],
    ],
    ['nothing else is left', [], ['prices']],
  ])('stay behind what they came after when %s', (_, shown, expected) => {
    const after = withHidden(
      before,
      page(...shown.map((id) => box(id))),
      hidden,
    );

    expect(inside(after)).toEqual(expected);
    expect(inside(after, 'prices')).toEqual(['table']);
  });

  it('keep their order when several are beside each other', () => {
    const several = page(box('a'), box('b'), box('c'), box('d'));
    const ids = ['a', 'b', 'd'];

    expect(
      inside(withHidden(several, withoutHidden(several, ids), ids)),
    ).toEqual(['a', 'b', 'c', 'd']);
  });

  it('come back in the same order when a page has what holds them last', () => {
    const grouped = page(
      box('first', 'group'),
      box('second', 'group'),
      box('group'),
    );

    for (const ids of [['group'], ['first']]) {
      const restored = withHidden(grouped, withoutHidden(grouped, ids), ids);

      expect(inside(restored)).toEqual(['group']);
      expect(inside(restored, 'group')).toEqual(['first', 'second']);
    }
  });

  it('take a combined shape with them that has nothing else in it', () => {
    const combined = page(
      { ...box('shape'), operation: 'union' } as PageNode,
      box('one', 'shape'),
      box('two', 'shape'),
    );
    const ids = ['one', 'two'];
    const shown = withoutHidden(combined, ids);

    expect(inside(shown)).toEqual([]);
    expect(withHidden(combined, shown, ids)).toEqual(combined);
    expect(inside(withoutHidden(combined, ['one']))).toEqual(['shape']);
  });

  it('cannot come back without what held them, or beside another with their ID', () => {
    expect(withHidden(before, page(box('hero')), ['table'])).toBeUndefined();
    expect(
      withHidden(before, page(box('hero'), box('prices')), hidden),
    ).toBeUndefined();
  });
});
