import { describe, expect, it } from 'vite-plus/test';
import { adaptDocument } from './adapt';
import { type Component, expandCopies } from './components';
import {
  dataPage,
  hasBrokenData,
  maximumDataNodes,
  type PageData,
} from './data-pages';
import { type GiveSource, nodeArticle } from './linked-nodes';
import type { ValueSource } from './page-links';
import {
  type ComponentFill,
  createPageDocument,
  currentPageDocument,
  emptyLayout,
  type PageDocument,
  type PageNode,
} from './pages';
import { elementPageAddress } from './plugin-elements';

type ListFill = NonNullable<ComponentFill['list']>;

const posts = '00000000-0000-4000-8000-000000000001';
const site = '00000000-0000-4000-8000-000000000002';
const cardId = '00000000-0000-4000-8000-0000000000c1';
const hug = { width: { mode: 'hug' }, height: { mode: 'hug' } } as const;

function page(...nodes: PageNode[]): PageDocument {
  const empty = createPageDocument();

  return { ...empty, nodes: [...empty.nodes, ...nodes] };
}

function text(id: string, parentId: string, words: string): PageNode {
  return {
    id,
    parentId,
    type: 'text',
    variant: 'paragraph',
    text: words,
    ...hug,
  };
}

const card: Component = {
  id: cardId,
  name: 'Post card',
  scope: { apps: [] },
  props: [
    { id: 'title', name: 'Title', kind: 'text', default: 'Placeholder' },
    { id: 'new', name: 'Is new', kind: 'visibility', default: true },
  ],
  design: {
    ...createPageDocument(),
    nodes: [
      {
        id: 'card',
        parentId: null,
        type: 'rectangle',
        text: '',
        layout: emptyLayout,
        ...hug,
      },
      {
        ...text('title', 'card', 'Placeholder'),
        links: { text: [{ prop: 'title' }] },
      } as PageNode,
      { ...text('badge', 'card', 'New'), bind: { visible: 'new' } },
      {
        ...text('jump', 'card', 'Up'),
        action: { type: 'scrollTo', nodeId: 'title' },
      },
    ],
  },
};

function cards(list: false | Partial<ListFill> = {}) {
  return expandCopies(
    page(
      {
        id: 'cards',
        parentId: 'root',
        type: 'component',
        component: cardId,
        ...hug,
        fill: {
          variable: posts,
          props: { title: { column: 'title' }, new: { column: 'new' } },
          ...(list && { list: { direction: 'vertical', gap: 8, ...list } }),
        },
      },
      text('after', 'root', 'After'),
    ),
    [card],
  );
}

/** A value of a plugin, which gives the one that it looks at. */
function given(column: string, variable = posts): ValueSource {
  return {
    source: { plugin: 'Rules', author: 'Someone', key: 'same' },
    inputs: { it: { variable, column } },
  };
}

const give: GiveSource = (_, read) => ({ cell: read('it') });

function rows(
  ...values: [string, boolean, (string | null)?][]
): Map<string, PageData> {
  return new Map([
    [
      posts,
      {
        status: 'ready',
        shape: 'list',
        columns: [
          { key: 'title', type: 'text' },
          { key: 'new', type: 'boolean' },
          { key: 'photo', type: 'image' },
        ],
        rows: values.map(([title, isNew, photo = null]) => [
          title,
          isNew,
          photo,
        ]),
      },
    ],
  ]);
}

function words(document: PageDocument) {
  return document.nodes.flatMap((node) =>
    node.type === 'text' ? [node.text] : [],
  );
}

describe('pages drawn with data', () => {
  it('draws a list’s design once for each row, in order', () => {
    const drawn = dataPage(cards(), rows(['One', true], ['Two', false]));

    expect(words(drawn.document)).toEqual([
      'One',
      'New',
      'Up',
      'Two',
      'Up',
      'After',
    ]);
    // Every element has its own ID and nothing left to resolve.
    expect(new Set(drawn.document.nodes.map((node) => node.id)).size).toBe(
      drawn.document.nodes.length,
    );
    expect(currentPageDocument.safeParse(drawn.document).success).toBe(true);
  });

  it('shows no more rows than the list has room for', () => {
    const drawn = dataPage(
      cards({ direction: 'horizontal', columns: 2, limit: 2 }),
      rows(['One', false], ['Two', false], ['Three', false]),
    );

    expect(words(drawn.document)).toEqual(['One', 'Up', 'Two', 'Up', 'After']);
    expect(
      drawn.document.nodes.find((node) => node.id === 'cards'),
    ).toMatchObject({ layout: { direction: 'horizontal', columns: 2 } });
  });

  it('keeps a list that scrolls sideways on its line on phones', () => {
    const drawn = dataPage(
      cards({ direction: 'horizontal', wrap: false, scroll: true }),
      rows(['One', false], ['Two', false]),
    );
    const phone = adaptDocument(drawn.document, 'compact', 'expanded');

    expect(phone.nodes.find((node) => node.id === 'cards')).toMatchObject({
      layout: { direction: 'horizontal', scroll: true },
    });
  });

  it('repeats a list’s contents for each row, with several values in one text', () => {
    const document = page(
      {
        id: 'posts',
        parentId: 'root',
        type: 'rectangle',
        text: '',
        layout: emptyLayout,
        ...hug,
        list: { variable: posts },
      },
      {
        id: 'item',
        parentId: 'posts',
        type: 'rectangle',
        text: '',
        layout: emptyLayout,
        ...hug,
      },
      {
        ...text('line', 'item', 'Title'),
        links: {
          text: [
            { variable: posts, column: 'title' },
            ' is new: ',
            { variable: posts, column: 'new' },
          ],
        },
      } as PageNode,
      text('after', 'root', 'After'),
    );
    const drawn = dataPage(document, rows(['One', true], ['Two', false]));

    expect(words(drawn.document)).toEqual([
      'One is new: Yes',
      'Two is new: No',
      'After',
    ]);
    expect(currentPageDocument.safeParse(drawn.document).success).toBe(true);
  });

  it('shows a formatted value as an article, and only its words when cut short', () => {
    const link = { variable: posts, column: 'title' };
    const article = '## Intro\n\nSome **bold** words';
    const { document } = dataPage(
      page(
        {
          ...text('body', 'root', 'Body'),
          links: { text: [link] },
        } as PageNode,
        {
          ...text('excerpt', 'root', 'Body'),
          links: { text: [{ ...link, display: { truncate: 15 } }] },
        } as PageNode,
      ),
      new Map([
        [
          posts,
          {
            status: 'ready',
            shape: 'one',
            columns: [{ key: 'title', type: 'formatted' }],
            rows: [[article]],
          },
        ],
      ]),
    );
    const [body, excerpt] = document.nodes.filter(
      (node) => node.type === 'text',
    );

    expect(nodeArticle(body!)).toBe(article);
    expect(nodeArticle(excerpt!)).toBeUndefined();
    expect(words(document)).toEqual([
      'Intro Some bold words',
      'Intro Some bold…',
    ]);
  });

  it('leads from each row of a list to the page of its item', () => {
    const itemPage = '00000000-0000-4000-8000-0000000000a1';
    const drawn = dataPage(
      page(
        {
          id: 'posts',
          parentId: 'root',
          type: 'rectangle',
          text: '',
          layout: emptyLayout,
          ...hug,
          list: { variable: posts },
          action: { type: 'navigate', pageId: itemPage },
        },
        text('item', 'posts', 'Read'),
      ),
      new Map([
        [
          posts,
          {
            status: 'ready',
            shape: 'list',
            columns: [{ key: 'slug', type: 'text' }],
            rows: [['one'], ['two']],
          },
        ],
      ]),
      undefined,
      {
        pages: new Map([[itemPage, 'collection']]),
        variables: new Map([
          [posts, { collection: 'collection', column: 'slug' }],
        ]),
      },
    );

    // The list itself has no item to open.
    expect(drawn.document.nodes.map((node) => node.action)).toEqual([
      undefined,
      undefined,
      { type: 'navigate', pageId: itemPage, item: 'one' },
      { type: 'navigate', pageId: itemPage, item: 'two' },
    ]);
  });

  it('gives an element of a plugin the page that a link of its row opens', () => {
    const [itemPage, other] = [
      '00000000-0000-4000-8000-0000000000a1',
      '00000000-0000-4000-8000-0000000000a2',
    ];
    const to = (pageId: string) => JSON.stringify({ type: 'navigate', pageId });
    const drawn = dataPage(
      page(
        {
          id: 'posts',
          parentId: 'root',
          type: 'rectangle',
          text: '',
          layout: emptyLayout,
          ...hug,
          list: { variable: posts },
        },
        {
          id: 'card',
          parentId: 'posts',
          type: 'plugin',
          plugin: { name: 'Card', author: 'Someone' },
          data: { url: { variable: posts, column: 'link' } },
          ...hug,
        },
      ),
      new Map([
        [
          posts,
          {
            status: 'ready',
            shape: 'list',
            columns: [
              { key: 'slug', type: 'text' },
              { key: 'link', type: 'link' },
            ],
            rows: [
              ['one', to(itemPage)],
              ['two', to(other)],
              ['three', JSON.stringify({ type: 'call', phone: '+1 23' })],
            ],
          },
        ],
      ]),
      undefined,
      {
        pages: new Map([[itemPage, 'collection']]),
        variables: new Map([
          [posts, { collection: 'collection', column: 'slug' }],
        ]),
      },
    );

    expect(
      drawn.document.nodes.flatMap((node) =>
        node.type === 'plugin' ? node.props?.['url'] : [],
      ),
    ).toEqual([
      elementPageAddress(itemPage, 'one'),
      elementPageAddress(other),
      'tel:+1 23',
    ]);
  });

  it('never opens another item than the one an element shows', () => {
    const itemPage = '00000000-0000-4000-8000-0000000000a1';
    const featured = '00000000-0000-4000-8000-0000000000f1';
    const action = { type: 'navigate', pageId: itemPage } as const;
    const document = page(
      {
        id: 'posts',
        parentId: 'root',
        type: 'rectangle',
        text: '',
        layout: emptyLayout,
        ...hug,
        list: { variable: posts },
        action,
      },
      text('row', 'posts', 'Read'),
      {
        ...text('featured', 'root', 'Featured'),
        links: { text: [{ variable: featured, column: 'slug' }] },
        action,
      } as PageNode,
      { ...text('own', 'root', 'Permalink'), action },
    );

    function opened(column: string | undefined) {
      const drawn = dataPage(
        document,
        new Map<string, PageData>([
          [
            featured,
            {
              status: 'ready',
              shape: 'one',
              columns: [{ key: 'slug', type: 'text' }],
              rows: [['first']],
            },
          ],
          [
            posts,
            {
              status: 'ready',
              shape: 'list',
              columns: [{ key: 'slug', type: 'text' }],
              rows: [['second']],
            },
          ],
        ]),
        undefined,
        {
          pages: new Map([[itemPage, 'collection']]),
          variables: new Map([
            [posts, { collection: 'collection', column }],
            [featured, { collection: 'collection', column: 'slug' }],
          ]),
          item: { collection: 'collection', slug: 'current' },
        },
      );

      return drawn.document.nodes
        .slice(2)
        .map(({ action }) =>
          action?.type === 'navigate' ? action.item : undefined,
        );
    }

    expect(opened('slug')).toEqual(['second', 'first', 'current']);
    // A list whose query leaves the address out has no item to open.
    expect(opened(undefined)).toEqual([undefined, 'first', 'current']);
  });

  it('opens the link of each row from a button in a list', () => {
    const document = page(
      {
        id: 'posts',
        parentId: 'root',
        type: 'rectangle',
        text: '',
        layout: emptyLayout,
        ...hug,
        list: { variable: posts },
      },
      {
        id: 'button',
        parentId: 'posts',
        type: 'rectangle',
        text: 'Read',
        layout: emptyLayout,
        ...hug,
        links: { action: { variable: posts, column: 'title' } },
      },
    );
    const drawn = dataPage(
      document,
      rows(['https://example.com/one', true], ['not a link', false]),
    );
    const buttons = drawn.document.nodes.filter(
      (node) => node.type === 'rectangle' && node.text === 'Read',
    );

    expect(buttons.map((node) => node.action)).toEqual([
      { type: 'openUrl', url: 'https://example.com/one' },
      undefined,
    ]);
  });

  it('keeps links to a section inside their own row', () => {
    const { document } = dataPage(cards(), rows(['One', true], ['Two', true]));
    const titles = document.nodes.filter(
      (node) => node.type === 'text' && ['One', 'Two'].includes(node.text),
    );
    const targets = document.nodes.flatMap((node) =>
      node.action?.type === 'scrollTo' ? [node.action.nodeId] : [],
    );

    expect(targets).toEqual(titles.map((node) => node.id));
  });

  it('shows nothing for a list without rows, unless it has an Empty design', () => {
    expect(words(dataPage(cards(), rows()).document)).toEqual(['After']);

    const designed = cards();
    const box = designed.nodes.find((node) => node.id === 'cards')!;
    box.states = [{ id: 'none', kind: 'empty', name: 'Empty' }];
    const drawn = dataPage(designed, rows());

    expect(drawn.states.active.get('cards')).toMatchObject({ id: 'none' });
    expect(words(drawn.document)).toContain('After');
    expect(words(drawn.document).length).toBeGreaterThan(1);
  });

  it.each([
    ['empty', 'ready', 'list'],
    ['empty', 'ready', 'one'],
    ['loading', 'loading', 'list'],
    ['error', 'error', 'list'],
  ] as const)(
    'shows the %s design of a collection list with %s %s data',
    (kind, status, shape) => {
      const document = page(
        {
          id: 'posts',
          parentId: 'root',
          type: 'rectangle',
          text: '',
          layout: emptyLayout,
          ...hug,
          list: { variable: posts },
          states: [{ id: 'fallback', kind, name: 'Fallback' }],
        },
        {
          ...text('message', 'posts', 'List fallback'),
          showIn: { owner: 'posts', states: ['fallback'] },
        },
      );
      const data = rows();
      const empty = data.get(posts)!;

      data.set(posts, { ...empty, status, shape });

      const drawn = dataPage(document, data);

      expect(drawn.states.active.get('posts')?.id).toBe('fallback');
      expect(words(drawn.document)).toEqual(['List fallback']);
    },
  );

  it('shows no words of the design for a row that does not exist', () => {
    const document = page({
      ...text('tagline', 'root', 'Your tagline'),
      links: { text: ['Hi ', { variable: site, column: 'tagline' }] },
    } as PageNode);
    const none: PageData = {
      status: 'ready',
      shape: 'one',
      columns: [{ key: 'tagline', type: 'text' }],
      rows: [],
    };
    const optional = dataPage(document, new Map([[site, none]]));

    expect(words(optional.document)).toEqual(['Hi ']);
    expect(optional.missing).toBe(false);
    expect(
      dataPage(document, new Map([[site, { ...none, required: true }]]))
        .missing,
    ).toBe(true);
    // Without its data, the element keeps its own words.
    expect(words(dataPage(document, new Map()).document)).toEqual([
      'Your tagline',
    ]);
  });

  it('keeps links on words beside the values of each row', () => {
    const pageId = '00000000-0000-4000-8000-0000000000d1';
    const document = page(
      {
        id: 'list',
        parentId: 'root',
        type: 'rectangle',
        text: '',
        layout: emptyLayout,
        list: { variable: posts },
        ...hug,
      },
      {
        ...text('line', 'list', ''),
        links: {
          text: [
            { variable: posts, column: 'title' },
            ': ',
            { words: 'read it', action: { type: 'navigate', pageId } },
            ' or go ',
            { words: 'up', action: { type: 'scrollTo', nodeId: 'line' } },
          ],
        },
      } as PageNode,
    );
    expect(currentPageDocument.safeParse(document).success).toBe(true);

    const drawn = dataPage(
      document,
      rows(['One', true], ['Two', true]),
      undefined,
      {
        pages: new Map([[pageId, 'posts']]),
        variables: new Map([[posts, { collection: 'posts', column: 'title' }]]),
      },
    );
    const lines = drawn.document.nodes.filter((node) => node.type === 'text');

    expect(lines.map((node) => node.text)).toEqual([
      'One: read it or go up',
      'Two: read it or go up',
    ]);
    expect(lines[1]!.links?.text).toEqual([
      'Two: ',
      { words: 'read it', action: { type: 'navigate', pageId, item: 'Two' } },
      ' or go ',
      { words: 'up', action: { type: 'scrollTo', nodeId: lines[1]!.id } },
    ]);
  });

  it('shows what a plugin gives texts, images and whether an element shows', () => {
    const shown = page(
      {
        id: 'list',
        parentId: 'root',
        type: 'rectangle',
        text: '',
        layout: emptyLayout,
        list: { variable: posts },
        ...hug,
      },
      {
        ...text('alone', 'list', 'Own'),
        links: { text: [given('title')] },
      } as PageNode,
      {
        ...text('among', 'list', 'Own'),
        links: { text: ['By ', given('title'), '!'] },
        visible: given('new'),
        overrides: { compact: { hidden: false } },
      } as PageNode,
      {
        id: 'image',
        parentId: 'list',
        type: 'image',
        assetId: site,
        alt: '',
        fit: 'cover',
        links: { image: given('photo') },
        ...hug,
      },
    );
    const data = rows(['One', true, cardId], ['', false, null]);
    const { document, undecided } = dataPage(
      currentPageDocument.parse(shown),
      data,
      undefined,
      undefined,
      give,
    );

    expect(undecided).toBe(false);
    // What it gives is final, also when that is nothing.
    expect(words(document)).toEqual(['One', 'By One!', '']);
    expect(
      document.nodes.flatMap((node) =>
        node.type === 'image' ? [node.assetId] : [],
      ),
    ).toEqual([cardId, undefined]);
    expect(JSON.stringify(document)).not.toMatch(/"(visible|source)"/);
  });

  it.each([
    ['its data is never read', { variable: site, column: 'new' }, give],
    ['its plugin is gone', given('new'), () => undefined],
    ['what its plugin looks at is never read', given('new', site), give],
  ])(
    'leaves out what nothing can decide about, as %s',
    (_, visible, plugins) => {
      const hidden = { ...text('secret', 'root', 'Secret'), visible };
      const drawn = dataPage(
        page(hidden as PageNode, text('inside', 'root', 'Shown')),
        rows(['One', true]),
        undefined,
        undefined,
        plugins,
      );

      expect(drawn.undecided).toBe(true);
      expect(words(drawn.document)).toEqual(['Shown']);
    },
  );

  it('finds links to values a variable does not have', () => {
    const columns = new Map([[posts, new Set(['title', 'new'])]]);

    expect(hasBrokenData(cards(), columns)).toBe(false);
    expect(hasBrokenData(cards(), new Map())).toBe(true);
    expect(hasBrokenData(cards(), new Map([[posts, new Set(['title'])]]))).toBe(
      true,
    );
  });

  it('says when lists draw more than a page may hold', () => {
    const many = Array.from(
      { length: maximumDataNodes / 2 },
      (_, index): [string, boolean] => [`Post ${index}`, true],
    );
    const drawn = dataPage(cards(), rows(...many));

    expect(drawn.tooLarge).toBe(true);
    expect(drawn.document.nodes.length).toBe(maximumDataNodes);
    expect(dataPage(cards(), rows(['One', true])).tooLarge).toBe(false);
  });
});
