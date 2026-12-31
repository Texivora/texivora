import {
  type ComponentProp,
  type CopyNode,
  createPageDocument,
  currentPageDocument,
  type PageNode,
} from '@texivora/kernel';
import { expect, it } from 'vite-plus/test';
import {
  exampleNode,
  syncProps,
  withSample,
} from '../src/routes/_studio/projects/-utils/component-props';

it('keeps unbound props and explicit defaults when a component saves', () => {
  const document = createPageDocument();
  const props: ComponentProp[] = [
    {
      id: crypto.randomUUID(),
      name: 'Title',
      kind: 'text',
      default: 'Default title',
    },
    {
      id: crypto.randomUUID(),
      name: 'Optional title',
      kind: 'text',
      default: 'Not bound yet',
    },
  ];
  const root = document.nodes[0]!;
  const design = {
    ...document,
    nodes: [
      {
        ...root,
        links: { text: ['Hi ', { prop: props[0]!.id }] },
      } as PageNode,
    ],
  };

  expect(syncProps(design, props).props).toEqual(props);
  expect(syncProps(design, props).design).toEqual(design);
});

it('removes an image with the prop that was all it showed', () => {
  const document = createPageDocument();
  const size = {
    parentId: document.nodes[0]!.id,
    width: { mode: 'fixed', value: 100 },
    height: { mode: 'fixed', value: 100 },
  } as const;
  const image = { ...size, type: 'image', alt: '', fit: 'cover' } as const;
  const assetId = crypto.randomUUID();
  const design = {
    ...document,
    nodes: [
      ...document.nodes,
      { ...image, id: 'only', bind: { link: 'cover' } },
      { ...image, id: 'own', assetId, bind: { link: 'cover' } },
    ] satisfies PageNode[],
  };
  const { design: left } = syncProps(design, []);

  expect(left.nodes.map((node) => node.id)).toEqual(['root', 'own']);
  expect(left.nodes[1]).toEqual({ ...image, id: 'own', assetId });
  expect(currentPageDocument.safeParse(left).success).toBe(true);
});

it('a cleared sample leaves the prop as it was saved', () => {
  const prop = { id: 'title', name: 'Title', default: null };

  expect(Object.keys(withSample({ ...prop, sample: 'Ada' }, ''))).toEqual(
    Object.keys(prop),
  );
});

it('shows a sample first, then what a copy has, then the default', () => {
  const document = createPageDocument();
  const root = document.nodes[0]!;
  const props: ComponentProp[] = [
    { id: 'a', name: 'A', kind: 'text', default: 'usual', sample: 'sample' },
    { id: 'b', name: 'B', kind: 'text', default: 'usual' },
    { id: 'c', name: 'C', kind: 'text', default: 'usual' },
  ];
  const node = {
    ...root,
    links: {
      text: [{ prop: 'a' }, ' ', { prop: 'b' }, ' ', { prop: 'c' }],
    },
  } as PageNode;
  const example: CopyNode = {
    id: 'copy',
    parentId: root.id,
    width: { mode: 'hug' },
    height: { mode: 'hug' },
    type: 'component',
    component: crypto.randomUUID(),
    props: { a: 'copy', b: 'copy' },
  };

  expect(exampleNode(node, { document, props, example })).toMatchObject({
    text: 'sample copy usual',
  });
});
