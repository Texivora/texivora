import { describe, expect, it } from 'vite-plus/test';
import {
  appComponents,
  type Component,
  componentsDocument,
  copiedComponents,
  createComponentsDocument,
  expandCopies,
  keepComponentScopes,
  makeComponent,
} from './components';
import { dataPage } from './data-pages';
import { linkedNode, type ReadLink } from './linked-nodes';
import {
  type CopyNode,
  createPageDocument,
  currentPageDocument,
  nodeVariables,
  type PageDocument,
  type PageNode,
  pageAssetIds,
  repeatedVariable,
} from './pages';

const app = '00000000-0000-4000-8000-000000000001';
const otherApp = '00000000-0000-4000-8000-000000000002';
const cardId = '00000000-0000-4000-8000-0000000000c1';
const asset = '00000000-0000-4000-8000-0000000000f1';
const otherAsset = '00000000-0000-4000-8000-0000000000f2';

function page(...nodes: PageNode[]): PageDocument {
  const empty = createPageDocument();

  return { ...empty, nodes: [...empty.nodes, ...nodes] };
}

/** A card in the page: a rectangle holding a title and an image. */
function cardPage() {
  return page(
    {
      id: 'card',
      parentId: 'root',
      type: 'rectangle',
      width: { mode: 'fixed', value: 240 },
      height: { mode: 'hug' },
      layout: {
        direction: 'vertical',
        gap: 8,
        padding: { top: 8, right: 8, bottom: 8, left: 8 },
        align: 'stretch',
        justify: 'start',
        wrap: false,
      },
      text: '',
    },
    {
      id: 'title',
      parentId: 'card',
      type: 'text',
      variant: 'heading',
      text: 'Title',
      width: { mode: 'fill' },
      height: { mode: 'hug' },
    },
    {
      id: 'photo',
      parentId: 'card',
      type: 'image',
      assetId: asset,
      alt: '',
      fit: 'cover',
      width: { mode: 'fill' },
      height: { mode: 'fixed', value: 120 },
    },
  );
}

/** The card as a component with a text prop for its title. */
function cardComponent(): { page: PageDocument; component: Component } {
  const made = makeComponent(cardPage(), 'card', {
    id: cardId,
    name: 'Post card',
    partId: app,
  })!;
  const component: Component = {
    ...made.component,
    props: [
      { id: 'title', name: 'Title', kind: 'text', default: 'Untitled' },
      { id: 'photo', name: 'Photo', kind: 'link', default: null },
      { id: 'new', name: 'Is new', kind: 'visibility', default: true },
    ],
    design: {
      ...made.component.design,
      nodes: made.component.design.nodes.map((node) => {
        if (node.id === 'title') {
          return {
            ...node,
            links: { text: [{ prop: 'title' }] },
            bind: { visible: 'new' },
          } as PageNode;
        }

        return node.id === 'photo'
          ? { ...node, bind: { link: 'photo' } }
          : node;
      }),
    },
  };

  return { page: made.page, component };
}

function copy(id: string, props: CopyNode['props']): CopyNode {
  return {
    id,
    parentId: 'root',
    type: 'component',
    component: cardId,
    width: { mode: 'fixed', value: 240 },
    height: { mode: 'hug' },
    props,
  };
}

function shown(document: PageDocument, id: string) {
  return document.nodes.find((node) => node.id === id);
}

describe('making a component', () => {
  it('moves the element into the main design and leaves a copy in its place', () => {
    const made = makeComponent(cardPage(), 'card', {
      id: cardId,
      name: 'Post card',
      partId: app,
    })!;

    expect(currentPageDocument.safeParse(made.page).success).toBe(true);
    expect(currentPageDocument.safeParse(made.component.design).success).toBe(
      true,
    );
    expect(made.page.nodes.map((node) => node.id)).toEqual(['root', 'card']);
    expect(shown(made.page, 'card')).toMatchObject({
      type: 'component',
      component: cardId,
      width: { mode: 'fixed', value: 240 },
    });
    expect(made.component.design.nodes.map((node) => node.id)).toEqual([
      'card',
      'title',
      'photo',
    ]);
    expect(made.component.scope.apps).toEqual([app]);
  });

  it('wraps an element other than a rectangle in a box', () => {
    const made = makeComponent(cardPage(), 'title', {
      id: cardId,
      name: 'Heading',
      partId: app,
    })!;

    expect(currentPageDocument.safeParse(made.component.design).success).toBe(
      true,
    );
    expect(
      made.component.design.nodes.find((node) => node.parentId === null)?.type,
    ).toBe('rectangle');
  });
});

describe('copies', () => {
  it('change with the main design while each keeps its prop values', () => {
    const { component } = cardComponent();
    const document = page(
      copy('first', {
        title: 'Hello',
        photo: { type: 'asset', assetId: otherAsset },
      }),
      copy('second', { title: 'World', new: false }),
    );
    // The main design gets a border and a new caption.
    const edited: Component = {
      ...component,
      design: {
        ...component.design,
        nodes: [
          ...component.design.nodes.map((node) =>
            node.parentId === null
              ? { ...node, appearance: { borderWidth: 2 } }
              : node,
          ),
          {
            id: 'caption',
            parentId: 'card',
            type: 'text',
            variant: 'paragraph',
            text: 'Read more',
            width: { mode: 'fill' },
            height: { mode: 'hug' },
          },
        ],
      },
    };
    const expanded = expandCopies(document, [edited]);

    for (const id of ['first', 'second']) {
      expect(shown(expanded, id)).toMatchObject({
        type: 'rectangle',
        appearance: { borderWidth: 2 },
      });
      expect(shown(expanded, `${id}-caption`)).toMatchObject({
        parentId: id,
        text: 'Read more',
      });
    }

    expect(shown(expanded, 'first-title')).toMatchObject({ text: 'Hello' });
    expect(shown(expanded, 'first-title')?.hidden).toBe(false);
    expect(shown(expanded, 'first-photo')).toMatchObject({
      assetId: otherAsset,
    });
    expect(shown(expanded, 'second-title')).toMatchObject({
      text: 'World',
      hidden: true,
    });
    expect(shown(expanded, 'second-photo')).toMatchObject({ assetId: asset });
  });

  it('use the defaults for props they give no value', () => {
    const { component } = cardComponent();
    const expanded = expandCopies(page(copy('only', {})), [component]);

    expect(shown(expanded, 'only-title')).toMatchObject({ text: 'Untitled' });
  });

  it('keep their design’s size-class looks under their own', () => {
    const { component } = cardComponent();
    const phone: Component = {
      ...component,
      design: {
        ...component.design,
        nodes: component.design.nodes.map((node) =>
          node.parentId === null
            ? {
                ...node,
                overrides: { compact: { appearance: { borderWidth: 4 } } },
              }
            : node,
        ),
      },
    };
    const expanded = expandCopies(
      page({
        ...copy('sized', {}),
        overrides: { compact: { width: { mode: 'fill' } } },
      }),
      [phone],
    );

    expect(shown(expanded, 'sized')?.overrides).toEqual({
      compact: { width: { mode: 'fill' }, appearance: { borderWidth: 4 } },
    });
  });

  it('keep their own size and place', () => {
    const { component } = cardComponent();
    const expanded = expandCopies(
      page({ ...copy('wide', {}), width: { mode: 'fill' } }),
      [component],
    );

    expect(shown(expanded, 'wide')?.width).toEqual({ mode: 'fill' });
  });

  it('show an empty box for a component that is gone', () => {
    const expanded = expandCopies(page(copy('lost', {})), []);

    expect(shown(expanded, 'lost')).toMatchObject({ type: 'rectangle' });
    expect(expanded.nodes).toHaveLength(2);
  });

  it('name the images of their link props', () => {
    expect(
      pageAssetIds(
        page(copy('one', { photo: { type: 'asset', assetId: otherAsset } })),
      ),
    ).toEqual([otherAsset]);
    expect(copiedComponents(page(copy('one', {})))).toEqual([cardId]);
  });
});

const posts = '00000000-0000-4000-8000-0000000000b1';

/** The posts a filled card shows, as a page reads them row by row. */
const columns = ['title', 'photo', 'fresh', 'address'];
const types = ['text', 'image', 'boolean', 'link'];
const rows = [
  [
    'First',
    otherAsset,
    true,
    JSON.stringify({ type: 'openUrl', url: 'https://example.com/first' }),
  ],
  ['Second', null, false, null],
];

function readRow(row: number): ReadLink {
  return ({ variable, column }) => {
    const index = columns.indexOf(column);
    const value = variable === posts ? rows[row]?.[index] : undefined;

    return value === undefined ? undefined : { value, type: types[index]! };
  };
}

function filledCard(list?: NonNullable<CopyNode['fill']>['list']) {
  const { component } = cardComponent();
  const fill: CopyNode['fill'] = {
    variable: posts,
    props: {
      title: { column: 'title', display: { case: 'upper' } },
      photo: { column: 'photo' },
      new: { column: 'fresh' },
    },
    ...(list && { list }),
  };
  const document = page({ ...copy('posts', { title: 'Mine' }), fill });

  return { document, expanded: expandCopies(document, [component]) };
}

describe('a filled copy', () => {
  it('reads its props from a row, and keeps its own values without one', () => {
    const { document, expanded } = filledCard();
    const title = shown(expanded, 'posts-title')!;

    expect(currentPageDocument.safeParse(document).success).toBe(true);
    expect(linkedNode(title, readRow(0))).toMatchObject({ text: 'FIRST' });
    expect(linkedNode(title, readRow(0)).hidden).toBe(false);
    expect(linkedNode(title, readRow(1))).toMatchObject({
      text: 'SECOND',
      hidden: true,
    });
    expect(linkedNode(title, readRow(2))).toMatchObject({ text: 'Mine' });

    const photo = shown(expanded, 'posts-photo')!;

    expect(linkedNode(photo, readRow(0))).toMatchObject({
      assetId: otherAsset,
    });
    expect(linkedNode(photo, readRow(1))).toMatchObject({ assetId: asset });
    expect(nodeVariables(shown(expanded, 'posts')!)).toEqual([posts]);
    expect(repeatedVariable(shown(expanded, 'posts')!)).toBeUndefined();
  });

  it('shows a prop as each copy maps it, an image in one and words in another', () => {
    const { component } = cardComponent();
    const placed: PageNode = {
      id: 'placed',
      parentId: component.design.nodes[0]!.id,
      type: 'text',
      text: '',
      variant: 'heading',
      width: { mode: 'fill' },
      height: { mode: 'hug' },
      links: { text: [{ prop: 'any' }] },
    };
    const card: Component = {
      ...component,
      props: [{ id: 'any', name: 'Any', default: null }],
      design: {
        ...component.design,
        nodes: [component.design.nodes[0]!, placed],
      },
    };
    const filled = (id: string, column: string): PageNode => ({
      ...copy(id, {}),
      fill: { variable: posts, props: { any: { column } } },
    });
    const { document } = dataPage(
      expandCopies(page(filled('one', 'photo'), filled('two', 'title')), [
        card,
      ]),
      new Map([
        [
          posts,
          {
            status: 'ready',
            shape: 'one',
            columns: columns.map((key, index) => ({
              key,
              type: types[index]!,
            })),
            rows,
          },
        ],
      ]),
    );

    expect(shown(document, 'one-placed')).toMatchObject({
      type: 'image',
      assetId: otherAsset,
      height: { mode: 'fixed' },
    });
    expect(shown(document, 'two-placed')).toMatchObject({
      type: 'text',
      variant: 'heading',
      text: 'First',
      height: { mode: 'hug' },
    });
  });

  it('stays hidden by its own choice until a row says otherwise', () => {
    const { component } = cardComponent();
    const expanded = expandCopies(
      page({
        ...copy('posts', { new: false }),
        fill: { variable: posts, props: { new: { column: 'fresh' } } },
      }),
      [component],
    );
    const title = shown(expanded, 'posts-title')!;

    expect(title.hidden).toBe(true);
    expect(linkedNode(title, readRow(2)).hidden).toBe(true);
    expect(linkedNode(title, readRow(0)).hidden).toBe(false);
    expect(linkedNode(title, readRow(1)).hidden).toBe(true);
  });

  it('goes where each row’s link leads, and nowhere for a row without one', () => {
    const { component } = cardComponent();
    const linked: Component = {
      ...component,
      props: [{ id: 'open', name: 'Open', kind: 'link', default: null }],
      design: {
        ...component.design,
        nodes: component.design.nodes.map((node) => {
          const { bind: _, ...rest } = node;

          return node.id === 'title'
            ? {
                ...node,
                bind: { link: 'open' },
                action: { type: 'openUrl', url: 'https://example.com' },
              }
            : rest;
        }) as PageNode[],
      },
    };
    const expanded = expandCopies(
      page({
        ...copy('posts', {}),
        fill: { variable: posts, props: { open: { column: 'address' } } },
      }),
      [linked],
    );
    const title = shown(expanded, 'posts-title')!;

    expect(linkedNode(title, readRow(0)).action).toEqual({
      type: 'openUrl',
      url: 'https://example.com/first',
    });
    expect(linkedNode(title, readRow(1)).action).toBeUndefined();
    expect(linkedNode(title, readRow(2)).action).toEqual(title.action);
  });

  it('is a stack of its main design for a list', () => {
    const { expanded } = filledCard({ direction: 'vertical', gap: 24 });
    const stack = shown(expanded, 'posts')!;

    expect(stack).toMatchObject({
      type: 'rectangle',
      width: { mode: 'fixed', value: 240 },
      layout: { direction: 'vertical', gap: 24 },
    });
    expect(repeatedVariable(stack)).toBe(posts);
    // Its one item is the design's root, which repeats for every row.
    expect(
      expanded.nodes.filter((node) => node.parentId === 'posts'),
    ).toMatchObject([
      { id: 'posts-card', width: { mode: 'fill' }, height: { mode: 'hug' } },
    ]);
    expect(shown(expanded, 'posts-title')?.parentId).toBe('posts-card');
  });

  it('can hold another filled copy, each reading its own list', () => {
    const { component } = cardComponent();
    const tags = '00000000-0000-4000-8000-0000000000b2';
    const outer: Component = {
      ...component,
      id: '00000000-0000-4000-8000-0000000000c2',
      name: 'Section',
      props: [],
      design: {
        ...component.design,
        nodes: [
          { ...component.design.nodes[0]!, id: 'box' },
          {
            ...copy('tags', {}),
            parentId: 'box',
            fill: {
              variable: tags,
              props: { title: { column: 'name' } },
              list: { direction: 'horizontal', gap: 4 },
            },
          },
        ],
      },
    };
    const expanded = expandCopies(
      page({
        ...copy('sections', {}),
        component: outer.id,
        fill: {
          variable: posts,
          props: {},
          list: { direction: 'vertical', gap: 0 },
        },
      }),
      [outer, component],
    );

    expect(repeatedVariable(shown(expanded, 'sections')!)).toBe(posts);
    expect(repeatedVariable(shown(expanded, 'sections-tags')!)).toBe(tags);
    expect(nodeVariables(shown(expanded, 'sections-tags-title')!)).toEqual([
      tags,
    ]);
  });
});

describe('an element of a plugin in a component', () => {
  const posts = '00000000-0000-4000-8000-0000000000d1';
  const card: Component = {
    id: cardId,
    name: 'Card',
    scope: { apps: [app] },
    props: [
      { id: 'title', name: 'Title', kind: 'text', default: '' },
      { id: 'image', name: 'Image', kind: 'link', default: null },
      { id: 'link', name: 'Link', kind: 'link', default: null },
    ],
    design: page({
      id: 'preview',
      parentId: 'root',
      type: 'plugin',
      plugin: { name: 'Card', author: 'Someone' },
      props: { title: 'Own' },
      data: {
        title: { prop: 'title' },
        image: { prop: 'image' },
        url: { prop: 'link' },
      },
      width: { mode: 'hug' },
      height: { mode: 'hug' },
    }),
  };
  const copy: CopyNode = {
    id: 'copy',
    parentId: 'root',
    type: 'component',
    component: cardId,
    width: { mode: 'hug' },
    height: { mode: 'hug' },
  };
  const drawn = (node: CopyNode) =>
    expandCopies(page(node), [card]).nodes.find(
      ({ type }) => type === 'plugin',
    );

  it('takes the values of its copy, or keeps its own', () => {
    expect(
      drawn({
        ...copy,
        props: {
          image: { type: 'asset', assetId: asset },
          link: { type: 'url', url: 'https://example.com/' },
        },
      }),
    ).toMatchObject({
      props: {
        title: 'Own',
        image: { type: 'asset', assetId: asset },
        url: 'https://example.com/',
      },
    });
  });

  it('gives plugins the values of its copy, also in others', () => {
    const inputs = {
      image: { prop: 'image' },
      inner: {
        source: { plugin: 'Rules', author: 'Someone', key: 'rules' },
        inputs: { title: { prop: 'title' }, link: { prop: 'link' } },
      },
    };
    const [root, preview] = card.design.nodes;
    const source = { ...inputs.inner, inputs };
    const ruled = {
      ...card,
      design: {
        ...card.design,
        nodes: [root!, { ...preview!, data: { image: source } } as PageNode],
      },
    };
    const node = expandCopies(
      page({ ...copy, props: { image: { type: 'asset', assetId: asset } } }),
      [ruled],
    ).nodes.find(({ type }) => type === 'plugin');

    // What the copy leaves empty has nothing to read.
    expect(node).toMatchObject({
      data: {
        image: {
          ...source,
          inputs: {
            image: { value: { type: 'asset', assetId: asset } },
            inner: { ...inputs.inner, inputs: {} },
          },
        },
      },
    });
  });

  it('gives plugins its values for texts, images and what shows', () => {
    const looksAt = (prop: string) => ({
      source: { plugin: 'Rules', author: 'Someone', key: 'rules' },
      inputs: { it: { prop } },
    });
    const [root] = card.design.nodes;
    const { width, height } = copy;
    const place = { parentId: root!.id, width, height };
    const ruled = {
      ...card,
      design: {
        ...card.design,
        nodes: [
          root!,
          {
            ...place,
            id: 'text',
            type: 'text',
            variant: 'paragraph',
            text: '',
            links: { text: ['By ', looksAt('title')] },
          },
          {
            ...place,
            id: 'photo',
            type: 'image',
            alt: '',
            fit: 'cover',
            links: { image: looksAt('image') },
            visible: looksAt('title'),
          },
        ] as PageNode[],
      },
    };
    const { nodes } = expandCopies(
      page({
        ...copy,
        visible: { variable: posts, column: 'new' },
        props: { title: 'One', image: { type: 'asset', assetId: asset } },
      }),
      [ruled],
    );
    const one = { inputs: { it: { value: 'One' } } };

    // Whether the copy itself shows is up to its page.
    expect(nodes.slice(-3)).toMatchObject([
      { visible: { variable: posts, column: 'new' } },
      { links: { text: ['By ', one] } },
      {
        links: {
          image: {
            inputs: { it: { value: { type: 'asset', assetId: asset } } },
          },
        },
        visible: one,
      },
    ]);
  });

  it('takes the values of the row that fills its copy', () => {
    const node = drawn({
      ...copy,
      fill: {
        variable: posts,
        props: { title: { column: 'title' }, image: { column: 'photo' } },
      },
    })!;
    const row: Record<string, ReturnType<ReadLink>> = {
      title: { value: 4, type: 'number' },
      photo: { value: otherAsset, type: 'image' },
    };

    expect(nodeVariables(node)).toEqual([posts]);
    expect(linkedNode(node, ({ column }) => row[column])).toMatchObject({
      props: { title: 4, image: { type: 'asset', assetId: otherAsset } },
    });
  });
});

describe('components document', () => {
  it('refuses a link default that is not an http address', () => {
    const { component } = cardComponent();
    const scripted: Component = {
      ...component,
      props: component.props.map((prop) =>
        prop.kind === 'link'
          ? { ...prop, default: { type: 'url', url: 'javascript:alert(1)' } }
          : prop,
      ),
    };

    expect(
      componentsDocument.safeParse({
        ...createComponentsDocument(),
        components: [scripted],
      }).success,
    ).toBe(false);
  });

  it('accepts a component with bound props', () => {
    const { component } = cardComponent();

    expect(
      componentsDocument.safeParse({
        ...createComponentsDocument(),
        components: [component],
      }).success,
    ).toBe(true);
  });

  it('accepts a named placeholder for an image and keeps the styled fallback', () => {
    const { component } = cardComponent();
    const item: Component = {
      ...component,
      props: [{ id: 'title', name: 'Title', default: null }],
      design: {
        ...component.design,
        nodes: component.design.nodes.map((node) =>
          node.type === 'image'
            ? { ...node, bind: { link: 'title' } }
            : { ...node, bind: undefined },
        ),
      },
    };
    expect(
      componentsDocument.parse({
        ...createComponentsDocument(),
        components: [item],
      }).components[0]?.props,
    ).toEqual([{ id: 'title', name: 'Title', default: null }]);

    const rendered = expandCopies(
      page(
        copy('fallback', {}),
        copy('mapped', { title: { type: 'asset', assetId: otherAsset } }),
      ),
      [item],
    );
    expect(rendered.nodes.filter((node) => node.type === 'image')).toEqual([
      expect.objectContaining({ assetId: asset, fit: 'cover' }),
      expect.objectContaining({ assetId: otherAsset, fit: 'cover' }),
    ]);
  });

  it('refuses text bound to a prop of another kind', () => {
    const { component } = cardComponent();
    const wrong: Component = {
      ...component,
      design: {
        ...component.design,
        nodes: component.design.nodes.map((node) =>
          node.id === 'title'
            ? ({ ...node, links: { text: [{ prop: 'new' }] } } as PageNode)
            : node,
        ),
      },
    };

    expect(
      componentsDocument.safeParse({
        ...createComponentsDocument(),
        components: [wrong],
      }).success,
    ).toBe(false);
  });

  it('refuses a component that contains a copy of itself', () => {
    const { component } = cardComponent();
    const looped: Component = {
      ...component,
      design: {
        ...component.design,
        nodes: [
          ...component.design.nodes,
          { ...copy('inner', {}), parentId: 'card' },
        ],
      },
    };

    expect(
      componentsDocument.safeParse({
        ...createComponentsDocument(),
        components: [looped],
      }).success,
    ).toBe(false);
  });

  it('refuses two components with the same name', () => {
    const { component } = cardComponent();

    expect(
      componentsDocument.safeParse({
        ...createComponentsDocument(),
        components: [
          component,
          { ...component, id: crypto.randomUUID(), name: 'post card' },
        ],
      }).success,
    ).toBe(false);
  });

  it('offers a component only in the apps of its scope', () => {
    const { component } = cardComponent();
    const document = {
      ...createComponentsDocument(),
      components: [component],
    };

    expect(appComponents(document, app)).toHaveLength(1);
    expect(appComponents(document, otherApp)).toHaveLength(0);
  });

  it('keeps only the apps the project has in scopes', () => {
    const { component } = cardComponent();
    const kept = keepComponentScopes(
      {
        ...createComponentsDocument(),
        components: [{ ...component, scope: { apps: [app, otherApp] } }],
      },
      new Set([otherApp]),
    );

    expect(kept.components[0]?.scope.apps).toEqual([otherApp]);
  });
});
