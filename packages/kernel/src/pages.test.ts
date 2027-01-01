import { describe, expect, it } from 'vite-plus/test';
import {
  actionLink,
  anchoredPosition,
  convertPositionedPage,
  createPageDocument,
  currentPageDocument,
  emptyLayout,
  linkAction,
  type PageDocument,
  pageAssetIds,
  pageDocument,
  pageDocumentVersion,
  pageFrame,
  placedGeometry,
  readPageDocument,
  withPageFrame,
} from './pages';
import { positionedPageDocument } from './positioned-pages';

const rectangle = {
  type: 'rectangle',
  x: 0,
  y: 0,
  layout: 'free',
  gap: { value: 0, unit: 'px' },
  padding: { value: 0, unit: 'px' },
  text: '',
};

/** A version 3 page using every feature conversion must keep. */
const positioned = {
  version: 3,
  nodes: [
    {
      ...rectangle,
      id: 'root',
      parentId: null,
      width: { value: 100, unit: '%' },
      height: { value: 800, unit: 'px' },
      sizing: 'content',
      appearance: { fontSize: 20 },
    },
    {
      ...rectangle,
      id: 'hero',
      parentId: 'root',
      name: 'Hero',
      x: 40,
      y: 60,
      width: { value: 50, unit: '%' },
      height: { value: 20, unit: 'rem' },
      layout: 'vertical',
      gap: { value: 1, unit: 'em' },
      padding: { value: 24, unit: 'px' },
      isGroup: true,
      action: { type: 'url', url: '#contact-us' },
    },
    {
      id: 'title',
      parentId: 'hero',
      type: 'text',
      variant: 'heading',
      x: 300,
      y: 300,
      width: { value: 10, unit: 'em' },
      height: { value: 10, unit: 'vh' },
      text: 'Welcome',
      action: {
        type: 'url',
        url: 'mailto:hello@example.com?subject=Hi%20there',
      },
    },
    {
      id: 'dot',
      parentId: 'root',
      type: 'circle',
      x: 12,
      y: 900,
      width: { value: 80, unit: 'px' },
      height: { value: 80, unit: 'px' },
      action: { type: 'url', url: 'tel:+1 555 0100' },
    },
    {
      ...rectangle,
      id: 'contact',
      parentId: 'root',
      name: 'Contact us',
      x: 0,
      y: 1200,
      width: { value: 1200, unit: 'px' },
      height: { value: 200, unit: 'px' },
      padding: { value: 10, unit: '%' },
      action: {
        type: 'page',
        pageId: '6f9619ff-8b86-4011-b42d-00c04fc964ff',
      },
    },
    {
      ...rectangle,
      id: 'missing',
      parentId: 'contact',
      x: 0,
      y: 0,
      width: { value: 10, unit: 'px' },
      height: { value: 10, unit: 'px' },
      action: { type: 'url', url: '#nowhere' },
    },
  ],
};

describe('page documents', () => {
  it('converts every version 3 feature so the page renders the same', () => {
    const before = JSON.stringify(positioned);
    const { document, notes } = convertPositionedPage(
      positionedPageDocument.parse(positioned),
    );
    const node = (id: string) => document.nodes.find((item) => item.id === id)!;

    expect(JSON.stringify(positioned)).toBe(before);
    expect(currentPageDocument.safeParse(document).success).toBe(true);
    expect(node('root')).toMatchObject({
      width: { mode: 'fixed', value: 1200 },
      height: { mode: 'hug', min: 800 },
      layout: { direction: 'free', gap: 0, align: 'start', justify: 'start' },
    });
    expect(node('root').position).toBeUndefined();
    expect(node('hero')).toMatchObject({
      name: 'Hero',
      isGroup: true,
      position: {
        mode: 'absolute',
        x: 40,
        y: 60,
        horizontal: 'left',
        vertical: 'top',
      },
      width: { mode: 'relative', percent: 50 },
      height: { mode: 'fixed', value: 320 },
      layout: {
        direction: 'vertical',
        // 1em at the inherited 20px font size.
        gap: 20,
        padding: { top: 24, right: 24, bottom: 24, left: 24 },
      },
      action: { type: 'scrollTo', nodeId: 'contact' },
    });
    // Stack children flow, so their old coordinates are dropped.
    expect(node('title').position).toBeUndefined();
    expect(node('title')).toMatchObject({
      // 10em at the heading's 32px size; 10vh of the 800px board.
      width: { mode: 'fixed', value: 320 },
      height: { mode: 'fixed', value: 80 },
      action: {
        type: 'email',
        address: 'hello@example.com',
        subject: 'Hi there',
      },
    });
    expect(node('dot').action).toEqual({ type: 'call', phone: '+1 555 0100' });
    expect(node('contact')).toMatchObject({
      action: {
        type: 'navigate',
        pageId: '6f9619ff-8b86-4011-b42d-00c04fc964ff',
      },
      layout: { padding: { top: 120, left: 120 } },
    });
    expect(node('missing').action).toBeUndefined();
    expect(notes).toEqual([
      { nodeId: 'title', kind: 'viewportLength' },
      { nodeId: 'contact', kind: 'relativeSpacing' },
      { nodeId: 'missing', kind: 'droppedLink' },
    ]);
  });

  it('reads every stored version and reports what conversion changed', () => {
    const converted = readPageDocument(positioned);
    const current = readPageDocument(createPageDocument());

    expect(converted.success && converted.notes).toHaveLength(3);
    expect(current).toMatchObject({ success: true, notes: [] });
    expect(pageDocument.parse(positioned).version).toBe(pageDocumentVersion);
    expect(readPageDocument({ version: 9, nodes: [] }).success).toBe(false);
  });

  it('starts new pages as a stretching vertical stack that grows with its content', () => {
    expect(createPageDocument().nodes).toEqual([
      expect.objectContaining({
        id: 'root',
        width: { mode: 'fixed', value: 1440 },
        height: { mode: 'hug', min: 1024 },
        layout: expect.objectContaining({
          direction: 'vertical',
          align: 'stretch',
        }),
      }),
    ]);
  });

  it('validates sizes, positions, layout and actions without arbitrary CSS', () => {
    const document = createPageDocument();
    const root = document.nodes[0]!;
    const child = {
      ...root,
      id: 'child',
      parentId: 'root',
      ...placedGeometry({ x: 10, y: 20, width: 100, height: 50 }),
    };
    const valid = (nodes: unknown[]) =>
      currentPageDocument.safeParse({ version: pageDocumentVersion, nodes })
        .success;

    expect(valid([root, child])).toBe(true);

    for (const width of [
      { mode: 'fill' },
      { mode: 'hug', min: 10, max: 400 },
      { mode: 'relative', percent: 50 },
    ]) {
      expect(valid([root, { ...child, width }])).toBe(true);
    }

    for (const width of [
      { mode: 'fixed', value: 0 },
      { mode: 'fixed', value: Infinity },
      { mode: 'relative', percent: -5 },
      { mode: 'fixed', value: 10, unit: 'px' },
      { mode: 'calc(100% - 1px)' },
    ]) {
      expect(valid([root, { ...child, width }])).toBe(false);
    }

    for (const action of [
      { type: 'openUrl', url: 'javascript:alert(1)' },
      { type: 'openUrl', url: 'data:text/html,hello' },
      { type: 'email', address: 'not an address' },
      { type: 'call', phone: 'call me' },
      { type: 'navigate', pageId: 'home' },
    ]) {
      expect(valid([root, { ...child, action }])).toBe(false);
    }

    expect(
      valid([root, { ...child, layout: { ...emptyLayout, gap: -1 } }]),
    ).toBe(false);
    expect(valid([{ ...root, position: child.position }])).toBe(false);
    expect(valid([root, { ...child, parentId: 'missing' }])).toBe(false);
    expect(valid([root, root])).toBe(false);
  });

  it('reads version 4 and 5 pages unchanged and takes theme tokens from version 5', () => {
    const document = createPageDocument();

    for (const version of [4, 5]) {
      const stored = { ...document, version };

      expect(pageDocument.parse(stored)).toEqual(document);
      expect(readPageDocument(stored)).toEqual({
        success: true,
        document,
        notes: [],
      });
    }

    const root = document.nodes[0]!;
    const themed = {
      ...root,
      layout: {
        ...emptyLayout,
        gap: { token: 'tok_space_md' },
        padding: { ...emptyLayout.padding, top: { token: 'tok_space_lg' } },
      },
      appearance: {
        fill: { token: 'tok_color_surface' },
        radius: { token: 'tok_radius_large' },
        textStyle: { token: 'tok_text_body' },
        letterSpacing: -0.5,
      },
    };
    const valid = (node: unknown) =>
      currentPageDocument.safeParse({
        version: pageDocumentVersion,
        nodes: [node],
      }).success;

    expect(valid(themed)).toBe(true);
    expect(
      valid({ ...themed, appearance: { fill: { token: 'surface' } } }),
    ).toBe(false);
    expect(
      valid({ ...themed, appearance: { fill: { token: 'tok_x', alpha: 1 } } }),
    ).toBe(false);
    expect(
      valid({ ...themed, appearance: { fontFamily: { token: 'tok_x' } } }),
    ).toBe(false);
  });

  it('links elements to variables from version 10 and reads version 9 pages unchanged', () => {
    const document = createPageDocument();
    const root = document.nodes[0]!;
    const posts = crypto.randomUUID();
    const title = crypto.randomUUID();
    const card = {
      id: 'card',
      parentId: 'root',
      type: 'rectangle',
      layout: root.type === 'rectangle' ? root.layout : undefined,
      text: '',
      ...placedGeometry({ x: 0, y: 0, width: 300, height: 200 }),
    };
    const heading = {
      id: 'heading',
      parentId: 'card',
      type: 'text',
      text: 'Title',
      variant: 'heading',
      ...placedGeometry({ x: 0, y: 0, width: 200, height: 40 }),
    };
    const valid = (nodes: unknown[]) =>
      currentPageDocument.safeParse({ version: pageDocumentVersion, nodes })
        .success;

    expect(
      valid([
        root,
        card,
        {
          ...heading,
          links: {
            text: [
              'Read ',
              { variable: posts, column: title, display: { case: 'upper' } },
            ],
          },
        },
      ]),
    ).toBe(true);
    expect(
      valid([
        root,
        card,
        { ...heading, links: { text: [{ variable: 'posts', column: title }] } },
      ]),
    ).toBe(false);
    expect(pageDocument.parse({ ...document, version: 9 }).version).toBe(
      pageDocumentVersion,
    );
  });

  it('drops the lists containers repeated for from version 13 pages, and says so', () => {
    const document = createPageDocument();
    const root = document.nodes[0]!;
    const variable = crypto.randomUUID();
    const text = [{ variable, column: 'title' }];
    const card = { ...root, id: 'card', parentId: 'root' };
    const stored = {
      version: 13,
      nodes: [
        root,
        { ...card, links: { list: { variable } } },
        { ...card, id: 'words', links: { text, list: { variable } } },
      ],
    };

    expect(readPageDocument(stored)).toEqual({
      success: true,
      document: {
        ...document,
        nodes: [root, card, { ...card, id: 'words', links: { text } }],
      },
      notes: [
        { nodeId: 'card', kind: 'droppedList' },
        { nodeId: 'words', kind: 'droppedList' },
      ],
    });
    expect(
      currentPageDocument.safeParse({
        ...stored,
        version: pageDocumentVersion,
      }).success,
    ).toBe(false);
  });

  it('repeats a container for a list from version 15 and reads version 14 pages unchanged', () => {
    const document = createPageDocument();
    const root = document.nodes[0]!;
    const list = { ...root, id: 'posts', parentId: 'root' };

    expect(
      readPageDocument({ ...document, version: 14, nodes: [root, list] }),
    ).toEqual({
      success: true,
      document: { ...document, nodes: [root, list] },
      notes: [],
    });
    expect(
      currentPageDocument.safeParse({
        ...document,
        nodes: [root, { ...list, list: { variable: crypto.randomUUID() } }],
      }).success,
    ).toBe(true);
    expect(
      currentPageDocument.safeParse({
        ...document,
        nodes: [
          root,
          {
            id: 'words',
            parentId: 'root',
            type: 'text',
            variant: 'paragraph',
            text: 'Hi',
            width: { mode: 'hug' },
            height: { mode: 'hug' },
            list: { variable: crypto.randomUUID() },
          },
        ],
      }).success,
    ).toBe(false);
  });

  it('takes an image only from its data from version 16', () => {
    const document = createPageDocument();
    const root = document.nodes[0]!;
    const image = {
      id: 'cover',
      parentId: 'root',
      type: 'image' as const,
      alt: '',
      fit: 'cover' as const,
      width: { mode: 'fill' as const },
      height: { mode: 'fixed' as const, value: 200 },
    };
    const link = { variable: crypto.randomUUID(), column: 'cover' };

    expect(
      currentPageDocument.safeParse({
        ...document,
        nodes: [root, { ...image, links: { image: link } }],
      }).success,
    ).toBe(true);
    expect(
      currentPageDocument.safeParse({ ...document, nodes: [root, image] })
        .success,
    ).toBe(false);
    expect(
      pageAssetIds({ nodes: [root, { ...image, links: { image: link } }] }),
    ).toEqual([]);
  });

  it('lays a row out as a grid from version 16 and reads version 15 pages unchanged', () => {
    const document = createPageDocument();
    const root = document.nodes[0]!;
    const row = {
      ...root,
      id: 'posts',
      parentId: 'root',
      layout: { ...emptyLayout, direction: 'horizontal' as const },
    };

    expect(
      readPageDocument({ ...document, version: 15, nodes: [root, row] }),
    ).toEqual({
      success: true,
      document: { ...document, nodes: [root, row] },
      notes: [],
    });

    for (const [columns, valid] of [
      [3, true],
      [0, false],
      [13, false],
      [1.5, false],
    ] as const) {
      expect(
        currentPageDocument.safeParse({
          ...document,
          nodes: [root, { ...row, layout: { ...row.layout, columns } }],
        }).success,
      ).toBe(valid);
    }
  });

  it('shows library images from version 9 and reads version 8 pages unchanged', () => {
    const document = createPageDocument();
    const root = document.nodes[0]!;
    const assetId = crypto.randomUUID();
    const image = {
      id: 'photo',
      parentId: 'root',
      type: 'image',
      assetId,
      alt: 'A lake at dawn',
      fit: 'cover',
      ...placedGeometry({ x: 0, y: 0, width: 300, height: 200 }),
    };
    const valid = (nodes: unknown[]) =>
      currentPageDocument.safeParse({ version: pageDocumentVersion, nodes })
        .success;

    expect(valid([root, image])).toBe(true);
    expect(valid([root, { ...image, alt: '' }])).toBe(true);
    expect(valid([root, { ...image, assetId: 'photo.png' }])).toBe(false);
    expect(valid([root, { ...image, alt: 'x'.repeat(501) }])).toBe(false);
    expect(valid([root, { ...image, fit: 'scale-down' }])).toBe(false);
    expect(valid([root, { ...image, src: 'https://example.com/a.png' }])).toBe(
      false,
    );
    // Images hold no other elements.
    expect(
      valid([root, image, { ...image, id: 'inside', parentId: 'photo' }]),
    ).toBe(false);
    // Size classes change where an image sits, never which image it is.
    expect(
      valid([
        root,
        { ...image, overrides: { compact: { assetId: crypto.randomUUID() } } },
      ]),
    ).toBe(false);

    expect(
      pageAssetIds({
        nodes: [
          root,
          image,
          { ...image, id: 'again' },
        ] as PageDocument['nodes'],
      }),
    ).toEqual([assetId]);
    expect(pageDocument.parse({ ...document, version: 8 })).toEqual(document);
  });

  it('keeps what plugins give any element, but always shows the page', () => {
    const document = createPageDocument();
    const [assetId, other] = [crypto.randomUUID(), crypto.randomUUID()];
    const visible = {
      source: { plugin: 'Rules', author: 'Someone', key: 'rules' },
      inputs: { usual: { value: { type: 'asset' as const, assetId: other } } },
    };
    const image = {
      id: 'image',
      parentId: 'root',
      type: 'image' as const,
      width: { mode: 'fill' as const },
      height: { mode: 'fill' as const },
      assetId,
      alt: '',
      fit: 'cover' as const,
      visible,
    };
    const page = { ...document, nodes: [...document.nodes, image] };

    expect(currentPageDocument.parse(page)).toEqual(page);
    // A release keeps the images of both.
    expect(pageAssetIds(page)).toEqual([assetId, other]);
    expect(
      currentPageDocument.safeParse({
        ...document,
        nodes: [{ ...document.nodes[0]!, visible }],
      }).success,
    ).toBe(false);
  });

  it('turns typed links into intents and back', () => {
    const document = createPageDocument();
    document.nodes.push({
      ...document.nodes[0]!,
      id: 'team',
      parentId: 'root',
      name: 'Our Team',
    });

    expect(linkAction('https://example.com', document.nodes)).toEqual({
      type: 'openUrl',
      url: 'https://example.com',
    });
    expect(linkAction('#our-team', document.nodes)).toEqual({
      type: 'scrollTo',
      nodeId: 'team',
    });
    expect(linkAction('#nobody', document.nodes)).toBeUndefined();
    expect(linkAction('javascript:alert(1)', document.nodes)).toBeUndefined();
    expect(actionLink({ type: 'scrollTo', nodeId: 'team' }, document)).toBe(
      '#our-team',
    );
    expect(
      actionLink({ type: 'email', address: 'a@b.co', subject: 'Hi' }, document),
    ).toBe('mailto:a@b.co?subject=Hi');
  });
});

describe('page frames', () => {
  it('switches frames by the page width and starting height', () => {
    const phone = withPageFrame(createPageDocument(), 'phone');

    expect(pageFrame(phone)).toBe('phone');
    expect(phone.nodes[0]).toMatchObject({
      width: { mode: 'fixed', value: 393 },
      height: { mode: 'hug', min: 852 },
    });
    expect(currentPageDocument.safeParse(phone).success).toBe(true);
  });
});

describe('anchoredPosition', () => {
  const box = { x: 100, y: 50, width: 200, height: 40 };
  const parent = { width: 1000, height: 600 };

  it('measures each anchor from its own edge', () => {
    expect(
      anchoredPosition({ horizontal: 'left', vertical: 'top' }, box, parent),
    ).toMatchObject({ x: 100, y: 50 });
    expect(
      anchoredPosition(
        { horizontal: 'right', vertical: 'bottom' },
        box,
        parent,
      ),
    ).toMatchObject({
      x: 700,
      y: 510,
      horizontal: 'right',
      vertical: 'bottom',
    });
    expect(
      anchoredPosition(
        { horizontal: 'center', vertical: 'center' },
        box,
        parent,
      ),
    ).toMatchObject({ x: -300, y: -230 });
  });

  it('keeps both insets when pinned to both sides', () => {
    const position = anchoredPosition(
      { horizontal: 'stretch', vertical: 'stretch' },
      box,
      parent,
    );

    expect(position).toMatchObject({ x: 100, right: 700, y: 50, bottom: 510 });
    expect(
      anchoredPosition({ horizontal: 'left', vertical: 'top' }, box, parent),
    ).not.toHaveProperty('right');
  });
});

describe('combined shapes', () => {
  function rectangle(
    id: string,
    parentId: string,
    box: { x: number; y: number; width: number; height: number },
  ) {
    return {
      id,
      parentId,
      type: 'rectangle' as const,
      layout: emptyLayout,
      text: '',
      ...placedGeometry(box),
    };
  }

  function combined(children: PageDocument['nodes']) {
    const document = createPageDocument();
    document.nodes.push(
      {
        ...rectangle('shape', 'root', { x: 0, y: 0, width: 200, height: 100 }),
        isGroup: true,
        operation: 'subtract',
      },
      ...children,
    );

    return document;
  }

  const circle = {
    id: 'circle',
    parentId: 'shape',
    type: 'circle' as const,
    ...placedGeometry({ x: 0, y: 0, width: 100, height: 100 }),
  };

  it('accepts rectangles, circles and other combined shapes', () => {
    const document = combined([
      circle,
      rectangle('square', 'shape', { x: 50, y: 0, width: 100, height: 100 }),
    ]);

    expect(currentPageDocument.safeParse(document).success).toBe(true);
  });

  it('refuses text, empty and resizable combined shapes', () => {
    const text = {
      id: 'text',
      parentId: 'shape',
      type: 'text' as const,
      text: 'Hi',
      variant: 'paragraph' as const,
      ...placedGeometry({ x: 0, y: 0, width: 100, height: 40 }),
    };
    const hugging = combined([circle]);
    hugging.nodes[1]!.width = { mode: 'hug' };

    expect(currentPageDocument.safeParse(combined([text])).success).toBe(false);
    expect(currentPageDocument.safeParse(combined([])).success).toBe(false);
    expect(currentPageDocument.safeParse(hugging).success).toBe(false);
  });
});

it('reads a text that was bound to a prop as a text of that prop', () => {
  const document = createPageDocument();
  const text = {
    id: 'title',
    parentId: 'root',
    type: 'text',
    text: 'Fallback',
    variant: 'paragraph',
    ...placedGeometry({ x: 0, y: 0, width: 100, height: 40 }),
  };
  const read = pageDocument.parse({
    ...document,
    version: 17,
    nodes: [
      ...document.nodes,
      { ...text, bind: { text: 'title', visible: 'shown' } },
    ],
  });

  expect(read.nodes.at(-1)).toEqual({
    ...text,
    links: { text: [{ prop: 'title' }] },
    bind: { visible: 'shown' },
  });
});
