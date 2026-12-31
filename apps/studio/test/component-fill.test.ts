import {
  type Component,
  createPageDocument,
  currentPageDocument,
  type PageNode,
} from '@texivora/kernel';
import type { QueryColumn } from '@texivora/queries';
import { expect, it } from 'vite-plus/test';
import {
  fillCopy,
  fittingColumns,
  matchedColumns,
  setCopyList,
  setFilledProp,
  unfillCopy,
} from '../src/routes/_studio/projects/-utils/component-fill';
import { propTypesFrom } from '../src/routes/_studio/projects/-utils/prop-types';
import type { LinkableVariable } from '../src/routes/_studio/projects/-utils/variables';

const noTypes = propTypesFrom([], []);
const app = crypto.randomUUID();
const size = {
  width: { mode: 'fixed', value: 240 },
  height: { mode: 'fixed', value: 120 },
} as const;
const root: PageNode = { ...createPageDocument().nodes[0]!, ...size };
const card: Component = {
  id: crypto.randomUUID(),
  name: 'Card',
  scope: { apps: [app] },
  props: [
    { id: 'title', name: 'Title', kind: 'text', default: '' },
    { id: 'note', name: 'Note', kind: 'text', default: '' },
    { id: 'picture', name: 'Picture', kind: 'link', default: null },
    { id: 'open', name: 'Open', kind: 'link', default: null },
    { id: 'fresh', name: 'Show badge', kind: 'visibility', default: true },
  ],
  design: {
    ...createPageDocument(),
    nodes: [
      { ...root, bind: { link: 'open' } },
      {
        ...size,
        id: 'picture',
        parentId: 'root',
        type: 'image',
        assetId: crypto.randomUUID(),
        alt: '',
        fit: 'cover',
        bind: { link: 'picture' },
      },
    ],
  },
};

function column(key: string, type: QueryColumn['type']): QueryColumn {
  return { key, name: key, type, field: null };
}

const columns = [
  column('title', 'text'),
  column('Body', 'long-text'),
  column('Cover', 'image'),
  column('Website', 'link'),
  column('New', 'boolean'),
];

function posts(shape: LinkableVariable['shape']): LinkableVariable {
  return {
    variable: {
      id: crypto.randomUUID(),
      name: 'Posts',
      source: { type: 'value', value: '' },
      scope: { project: true, apps: [], pages: [] },
      loading: 'automatic',
    },
    columns,
    shape,
  };
}

/** A page whose stack holds one copy of the card. */
function copied() {
  const page = createPageDocument();

  return {
    ...page,
    nodes: [
      ...page.nodes,
      {
        ...size,
        id: 'copy',
        parentId: 'root',
        type: 'component' as const,
        component: card.id,
      },
    ],
  };
}

it('matches props to columns by name, and to the only column that fits', () => {
  expect(matchedColumns(card, columns, noTypes)).toEqual({
    title: { column: 'title' },
    picture: { column: 'Cover' },
    open: { column: 'Website' },
    fresh: { column: 'New' },
  });
  // With two images to choose from, the builder chooses.
  expect(
    matchedColumns(card, [...columns, column('Thumbnail', 'image')], noTypes)
      .picture,
  ).toBeUndefined();
});

it('fills a copy from a list as a stack, and gives it its size back', () => {
  const filled = fillCopy(copied(), 'copy', card, posts('list'), noTypes);

  expect(currentPageDocument.safeParse(filled).success).toBe(true);
  expect(filled.nodes[1]).toMatchObject({
    height: { mode: 'hug' },
    width: size.width,
    fill: { list: { direction: 'vertical' } },
  });

  const across = setCopyList(filled, 'copy', card, {
    direction: 'horizontal',
    gap: 8,
  });

  expect(across.nodes[1]).toMatchObject({ width: { mode: 'fill' } });
  expect(unfillCopy(across, 'copy', card)).toEqual(copied());
});

it('keeps a list’s stack for another list, and drops it for a single row', () => {
  const filled = fillCopy(copied(), 'copy', card, posts('list'), noTypes);
  const across = setCopyList(filled, 'copy', card, {
    direction: 'horizontal',
    gap: 8,
  });

  expect(
    fillCopy(across, 'copy', card, posts('list'), noTypes).nodes[1],
  ).toMatchObject({
    width: { mode: 'fill' },
    fill: { list: { direction: 'horizontal', gap: 8 } },
  });

  const single = fillCopy(across, 'copy', card, posts('one'), noTypes);

  expect(single.nodes[1]).toMatchObject(size);
  expect(single.nodes[1]).not.toHaveProperty('fill.list');
});

it('fills one copy from a single row at its own size', () => {
  const filled = fillCopy(copied(), 'copy', card, posts('one'), noTypes);

  expect(filled.nodes[1]).toMatchObject(size);
  expect(filled.nodes[1]).not.toHaveProperty('fill.list');

  const own = setFilledProp(filled, 'copy', 'title', undefined);

  expect(own.nodes[1]).not.toHaveProperty('fill.props.title');
});

it('offers image fields to a prop that a text shows alone', () => {
  const photo = { id: 'photo', name: 'Cover', default: null };
  const placed: PageNode = {
    ...size,
    id: 'placed',
    parentId: 'root',
    type: 'text',
    text: '',
    variant: 'paragraph',
    links: { text: [{ prop: 'photo' }] },
  };
  const design = { ...createPageDocument(), nodes: [root, placed] };
  const names = (from: typeof design) =>
    fittingColumns({ design: from }, photo, columns, noTypes).map(
      (item) => item.name,
    );

  expect(names(design)).toContain('Cover');
  expect(matchedColumns({ design, props: [photo] }, columns, noTypes)).toEqual({
    photo: { column: 'Cover' },
  });

  // Between words, a picture has no place.
  const worded = {
    ...design,
    nodes: [
      root,
      { ...placed, links: { text: ['By ', { prop: 'photo' }] } },
    ] satisfies PageNode[],
  };

  expect(names(worded)).not.toContain('Cover');
});

it('gives an image of a plugin’s element no address', () => {
  const picture = {
    id: 'picture',
    name: 'Picture',
    kind: 'link',
    default: null,
  } as const;
  const design = {
    ...createPageDocument(),
    nodes: [
      root,
      {
        ...size,
        id: 'preview',
        parentId: 'root',
        type: 'plugin',
        plugin: { name: 'Link card', author: 'Texivora' },
        data: { image: { prop: 'picture' } },
      } satisfies PageNode,
    ],
  };
  const typesOf = propTypesFrom(
    [
      {
        plugin: { name: 'Link card', author: 'Texivora' },
        fields: [
          {
            name: 'image',
            label: 'Image',
            isOptional: true,
            type: 'image' as const,
          },
        ],
      },
    ],
    [],
  );
  const website = column('Website', 'link');
  const cover = column('Cover', 'image');

  expect(
    matchedColumns({ design, props: [picture] }, [website], typesOf),
  ).toEqual({});
  expect(
    fittingColumns({ design }, picture, [website, cover], typesOf),
  ).toEqual([cover]);
});
