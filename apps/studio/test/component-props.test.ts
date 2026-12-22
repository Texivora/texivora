import {
  type ComponentProp,
  createPageDocument,
  type PageNode,
} from '@texivora/kernel';
import { expect, it } from 'vite-plus/test';
import {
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

it('a cleared sample leaves the prop as it was saved', () => {
  const prop = { id: 'title', name: 'Title', default: null };

  expect(Object.keys(withSample({ ...prop, sample: 'Ada' }, ''))).toEqual(
    Object.keys(prop),
  );
});
