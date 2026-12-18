import {
  createPageDocument,
  type PageDocument,
  type PageNode,
} from '@texivora/kernel';
import { expect, it } from 'vite-plus/test';
import { canRepeatList } from '../src/routes/_studio/projects/-utils/variable-list';

/** A container that repeats for a list variable. */
function list(root: PageNode, id: string, parentId: string): PageNode {
  if (root.type !== 'rectangle') {
    throw new Error('A page starts with a rectangle.');
  }

  return {
    ...root,
    id,
    parentId,
    links: { list: { variable: crypto.randomUUID() } },
  };
}

it('repeats only the outermost list, so nested templates stay editable', () => {
  const page = createPageDocument();
  const root = page.nodes[0]!;
  const document: PageDocument = {
    ...page,
    nodes: [root, list(root, 'outer', root.id), list(root, 'inner', 'outer')],
  };

  expect(canRepeatList(document, document.nodes[1]!)).toBe(true);
  expect(canRepeatList(document, document.nodes[2]!)).toBe(false);
});
