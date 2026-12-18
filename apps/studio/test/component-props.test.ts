import { type ComponentProp, createPageDocument } from '@texivora/kernel';
import { expect, it } from 'vite-plus/test';
import { syncProps } from '../src/routes/_studio/projects/-utils/component-props';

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
    nodes: [{ ...root, bind: { text: props[0]!.id } }],
  };

  expect(syncProps(design, props).props).toEqual(props);
  expect(syncProps(design, props).design).toEqual(design);
});
