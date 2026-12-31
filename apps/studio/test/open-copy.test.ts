import {
  type Component,
  type CopyNode,
  createPageDocument,
  emptyLayout,
  filledValues,
  type PageDocument,
  type PageNode,
} from '@texivora/kernel';
import { expect, test } from 'vite-plus/test';
import {
  editOpenCopy,
  openCopy,
} from '../src/routes/_studio/projects/-utils/open-copy';

const size = {
  width: { mode: 'fixed' as const, value: 200 },
  height: { mode: 'fixed' as const, value: 100 },
};

function at(x: number, y: number) {
  return {
    mode: 'absolute' as const,
    horizontal: 'left' as const,
    vertical: 'top' as const,
    x,
    y,
  };
}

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
        links: { text: [{ prop: 'title' }] },
        position: at(10, 10),
        ...size,
      },
    ],
  },
};

const list: CopyNode['fill'] = {
  variable: '613be93f-e323-4a77-85b6-55dd68675751',
  props: { title: { column: 'title' } },
  list: { direction: 'vertical', gap: 16 },
};

function opened(fill?: CopyNode['fill']) {
  const page = createPageDocument();
  const copy: CopyNode = {
    id: 'copy',
    parentId: page.nodes[0]!.id,
    type: 'component',
    component: component.id,
    ...size,
    ...(fill && { fill }),
  };

  return openCopy(
    { ...page, nodes: [...page.nodes, copy] },
    copy,
    component,
    'expanded',
    'expanded',
  );
}

function edit(
  open: ReturnType<typeof opened>,
  change: (node: PageNode) => PageNode,
  extra: PageNode[] = [],
  shown: 'expanded' | 'compact' = 'expanded',
) {
  const edited: PageDocument = {
    ...open.document,
    nodes: [
      ...open.document.nodes.map((node) =>
        node.id === 'copy-text' ? change(node) : node,
      ),
      ...extra,
    ],
  };
  const result = editOpenCopy(open, edited, shown, 'expanded');

  if (typeof result === 'string') {
    throw new Error(result);
  }

  return result;
}

test.each([
  ['a copy', undefined],
  ['a copy filled from a list', list],
])('%s takes a moved and resized prop into its component only', (_, fill) => {
  const open = opened(fill);
  const { design, page } = edit(open, (node) => ({
    ...node,
    position: at(40, 50),
    width: { mode: 'fixed', value: 90 },
  }));

  expect(page).toEqual(open.page);
  expect(design).toEqual({
    ...component.design,
    nodes: [
      component.design.nodes[0],
      {
        ...component.design.nodes[1],
        position: at(40, 50),
        width: { mode: 'fixed', value: 90 },
      },
    ],
  });
});

test('words typed around a placed prop change the component, not its value', () => {
  const text = ['Hello ', { prop: 'title' }];
  const { design, page } = edit(
    opened(),
    (node) => ({ ...node, links: { text } }) as PageNode,
  );

  expect(page).toEqual(opened().page);
  expect(design?.nodes[1]).toEqual({
    ...component.design.nodes[1],
    links: { text },
  });
});

test('what a plugin looks at keeps its prop, and draws what the copy gives', () => {
  const visible = {
    source: { plugin: 'Rules', author: 'Someone', key: 'rules' },
    inputs: { it: { prop: 'title' } },
  };
  const [box, text] = component.design.nodes;
  const ruled = {
    ...component,
    props: [{ id: 'title', name: 'Title', default: 'Hello' }],
    design: { ...component.design, nodes: [box!, { ...text!, visible }] },
  };
  const { page, copy } = opened();
  const open = openCopy(page, copy, ruled, 'expanded', 'expanded');
  const node = open.document.nodes.at(-1)!;

  expect(node.visible).toEqual(visible);
  expect(filledValues(node)?.drawn).toMatchObject({
    visible: { inputs: { it: { value: 'Hello' } } },
  });
  expect(
    edit(open, (item) => ({ ...item, name: 'Name' })).design?.nodes[1],
  ).toEqual({ ...text, visible, name: 'Name' });
});

test('an element added inside a copy joins its component', () => {
  const open = opened();
  const { design, ids } = edit(open, (node) => node, [
    { ...open.document.nodes.at(-1)!, id: 'new' },
  ]);

  expect(design?.nodes.at(-1)).toMatchObject({
    id: 'new',
    parentId: 'box',
    text: '',
    links: { text: [{ prop: 'title' }] },
  });
  expect(ids.get('new')).toBe('copy-new');
});

test('a prop moved on phones moves only there', () => {
  const { design } = edit(
    opened(),
    (node) => ({ ...node, position: at(1, 2) }),
    [],
    'compact',
  );

  expect(design?.nodes[1]).toMatchObject({
    position: at(10, 10),
    overrides: { compact: { position: at(1, 2) } },
  });
});

test('elements stay on their side of a copy', () => {
  const open = opened();
  const edited = {
    ...open.document,
    nodes: open.document.nodes.map((node) =>
      node.id === 'copy-text'
        ? { ...node, parentId: open.document.nodes[0]!.id }
        : node,
    ),
  };

  expect(editOpenCopy(open, edited, 'expanded', 'expanded')).toEqual(
    expect.any(String),
  );
});
