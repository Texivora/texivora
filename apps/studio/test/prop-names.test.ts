import {
  type Component,
  createPageDocument,
  emptyLayout,
  type PageDocument,
} from '@texivora/kernel';
import { expect, test } from 'vite-plus/test';
import { showPropNames } from '../src/routes/_studio/projects/-utils/prop-names';
import { sizedCopies } from '../src/routes/_studio/projects/-utils/size-preview';

const size = {
  width: { mode: 'fixed' as const, value: 200 },
  height: { mode: 'fixed' as const, value: 100 },
};

test('a placed prop shows its name when the copy’s own value is empty', () => {
  const component: Component = {
    id: '1dda2f1c-f0c4-4f1a-a596-20115ca176e9',
    name: 'Card',
    scope: { apps: ['fc8630b6-6327-4883-81cd-a3ad3adc027b'] },
    props: [{ id: 'title', name: 'Title', default: null }],
    design: {
      ...createPageDocument(),
      nodes: [
        {
          id: 'box',
          parentId: null,
          type: 'rectangle',
          text: '',
          layout: emptyLayout,
          ...size,
        },
        {
          id: 'text',
          parentId: 'box',
          type: 'text',
          variant: 'paragraph',
          text: '',
          bind: { text: 'title' },
          ...size,
        },
      ],
    },
  };
  const page = createPageDocument();
  const document: PageDocument = {
    ...page,
    nodes: [
      ...page.nodes,
      {
        id: 'copy',
        parentId: page.nodes[0]!.id,
        type: 'component',
        component: component.id,
        props: { title: '' },
        fill: {
          variable: '613be93f-e323-4a77-85b6-55dd68675751',
          props: {},
          list: { direction: 'vertical', gap: 16 },
        },
        ...size,
      },
    ],
  };

  function placedText(editing?: Component) {
    const shown = showPropNames(document, [component], editing);

    return sizedCopies(
      shown.document,
      shown.components,
      'expanded',
      'expanded',
    ).nodes.find((node) => node.id === 'copy-text');
  }

  expect(placedText()).toMatchObject({ text: '{Title}' });
  expect(placedText(component)).toMatchObject({ text: '{Title}' });
});
