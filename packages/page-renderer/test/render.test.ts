import {
  createPageDocument,
  emptyLayout,
  type PageDocument,
  pageDocument,
  placedGeometry,
  positionedPageDocument,
} from '@texivora/kernel';
import { describe, expect, it } from 'vite-plus/test';
import {
  contentHeight,
  hoverPaint,
  nodeStyle,
  renderPage,
  sectionId,
} from '../src/index';

const rectangle = {
  type: 'rectangle' as const,
  layout: 'free' as const,
  gap: { value: 0, unit: 'px' as const },
  padding: { value: 0, unit: 'px' as const },
  text: '',
};

/** A version 3 landing page, as stored before version 4. */
function positionedLandingPage() {
  return positionedPageDocument.parse({
    version: 3,
    nodes: [
      {
        ...rectangle,
        id: 'root',
        parentId: null,
        x: 0,
        y: 0,
        width: { value: 1200, unit: 'px' },
        height: { value: 800, unit: 'px' },
        sizing: 'content',
      },
      {
        ...rectangle,
        id: 'card',
        parentId: 'root',
        name: 'Pricing card',
        x: 40,
        y: 60,
        width: { value: 400, unit: 'px' },
        height: { value: 300, unit: 'px' },
        appearance: { fill: '#112233', radius: 12 },
        action: { type: 'url', url: '#footer' },
      },
      {
        ...rectangle,
        id: 'cta',
        parentId: 'card',
        name: 'Buy now',
        x: 20,
        y: 200,
        width: { value: 160, unit: 'px' },
        height: { value: 48, unit: 'px' },
        text: 'Buy <now> & "save"',
        action: {
          type: 'page',
          pageId: '6f9619ff-8b86-4011-b42d-00c04fc964ff',
        },
      },
      {
        id: 'title',
        parentId: 'card',
        type: 'text',
        variant: 'heading',
        x: 20,
        y: 20,
        width: { value: 300, unit: 'px' },
        height: { value: 60, unit: 'px' },
        text: '<script>alert(1)</script>',
      },
      {
        ...rectangle,
        id: 'footer',
        parentId: 'root',
        name: 'Footer',
        x: 0,
        y: 2400,
        width: { value: 1200, unit: 'px' },
        height: { value: 200, unit: 'px' },
      },
    ],
  });
}

function landingPage(): PageDocument {
  return pageDocument.parse(positionedLandingPage());
}

describe('page renderer', () => {
  // The snapshot was recorded by the version 3 renderer, so a converted page
  // that doesn't adapt must produce exactly the markup and styles it
  // produced before.
  it('renders deterministic, escaped markup and styles', () => {
    const document = { ...landingPage(), adapt: false };
    const first = renderPage(document, { pageHref: () => '/about' });

    expect(renderPage(document, { pageHref: () => '/about' })).toEqual(first);
    expect(first.html).not.toContain('<script>');
    expect(first.html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(first.html).toContain('Buy &lt;now&gt; &amp; &quot;save&quot;');
    expect(first.css).toContain('background-color:#112233');
    expect(first.css).toContain('border-radius:12px');
    expect(first.css).toContain(`height:${contentHeight(document, 'root')}px`);
    expect(first).toMatchSnapshot();
  });

  it('lets what is in a hugging design make it taller, such as text', () => {
    const document = createPageDocument();
    const root = document.nodes[0]!;

    if (root.type === 'rectangle') {
      root.layout = { ...root.layout, direction: 'vertical', clip: true };
      root.height = { mode: 'hug', min: 40 };
    }

    const { css } = renderPage(document);
    const own = /\.e0\{([^}]*)\}/.exec(css)![1]!.split(';');

    expect(own).toContain('min-height:40px');
    expect(own.some((rule) => /^height:\d/.test(rule))).toBe(false);
  });

  it('lets the deepest action take clicks inside a linked card', () => {
    const { html } = renderPage(landingPage(), { pageHref: () => '/about' });
    const card = html.indexOf('aria-label="Pricing card"');
    const cta = html.indexOf('aria-label="Buy now"');

    expect(html).toMatch(
      /<div class="e1 shape"[^>]*><a class="action" href="#footer"/,
    );
    expect(html).toContain('<div class="c1 through">');
    expect(html).toContain('<div class="e2 shape target" id="buy-now">');
    expect(html).toContain('<div class="e3 through">');
    expect(card).toBeGreaterThan(-1);
    expect(cta).toBeGreaterThan(card);
  });

  it('renders a bounded scrolling frame with a keyboard focus target', () => {
    const document = landingPage();
    document.nodes = document.nodes.map((node) =>
      node.id === 'card' && node.type === 'rectangle'
        ? { ...node, layout: { ...node.layout, scroll: true } }
        : node,
    );
    const { html, css } = renderPage(document);

    expect(html).toContain('tabindex="0"');
    expect(css).toContain('overflow:auto');
    expect(css).toContain('overscroll-behavior:contain');
  });

  it('anchors sections once and drops page links without a destination', () => {
    const document = landingPage();
    document.nodes.push({ ...document.nodes[4]!, id: 'footer-copy' });
    const { html } = renderPage(document);

    expect(html.match(/id="footer"/g)).toHaveLength(1);
    expect(html).toContain('id="pricing-card"');
    expect(html).not.toContain('aria-label="Buy now"');
    expect(sectionId('  Our Team! ')).toBe('our-team');
  });

  it('links scroll targets without a section name by their ID', () => {
    const document = landingPage();
    const footer = document.nodes.find((node) => node.id === 'footer')!;
    delete footer.name;
    const { html } = renderPage(document);

    expect(html).toContain('href="#node-footer"');
    expect(html).toContain('id="node-footer"');
  });

  it('lines text up vertically inside its box', () => {
    const document = landingPage();
    const text = document.nodes.find((node) => node.type === 'text')!;
    const style = nodeStyle(document, {
      ...text,
      appearance: { verticalAlign: 'bottom' },
    });

    expect(style).toMatchObject({
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'flex-end',
    });
    expect(nodeStyle(document, text).display).toBeUndefined();
  });

  it('renders email and telephone intents as links', () => {
    const document = landingPage();
    document.nodes[1] = {
      ...document.nodes[1]!,
      action: { type: 'email', address: 'hi@example.com', subject: 'A & B' },
    };
    document.nodes[2] = {
      ...document.nodes[2]!,
      action: { type: 'call', phone: '+1 555 0100' },
    };
    const { html } = renderPage(document);

    expect(html).toContain('href="mailto:hi@example.com?subject=A%20%26%20B"');
    expect(html).toContain('href="tel:+1 555 0100"');
  });

  it('links words inside a text, and leaves dead links as words', () => {
    const document = createPageDocument();
    document.nodes.push({
      id: 'text',
      parentId: 'root',
      type: 'text',
      variant: 'paragraph',
      text: 'Read <this  one> & that',
      width: { mode: 'hug' },
      height: { mode: 'hug' },
      links: {
        text: [
          'Read ',
          {
            words: '<this  one>',
            action: { type: 'openUrl', url: 'https://example.com/?a=1&b="2"' },
          },
          ' & ',
          {
            words: 'that',
            action: {
              type: 'navigate',
              pageId: '6f9619ff-8b86-4011-b42d-00c04fc964ff',
            },
          },
        ],
      },
    });

    expect(renderPage(document).html).toContain(
      // Spaces in a link collapse, so repeated ones are kept apart.
      '<p class="text">Read <a class="link" href="https://example.com/?a=1&amp;b=&quot;2&quot;">&lt;this\u00a0 one&gt;</a> &amp; that</p>',
    );
  });

  it('changes an element on hover, with the card that opens something', () => {
    const document = createPageDocument();
    document.nodes.push(
      {
        id: 'card',
        parentId: 'root',
        type: 'rectangle',
        text: '',
        layout: emptyLayout,
        width: { mode: 'hug' },
        height: { mode: 'hug' },
        action: { type: 'openUrl', url: 'https://example.com' },
        appearance: {
          borderWidth: 1,
          hover: { borderColor: '#ff0000', borderWidth: 2 },
        },
        overrides: { compact: { appearance: { hover: {} } } },
      },
      {
        id: 'title',
        parentId: 'card',
        type: 'text',
        variant: 'heading',
        text: 'Title',
        width: { mode: 'hug' },
        height: { mode: 'hug' },
        appearance: { hover: { color: { token: 'tok_color_primary' } } },
      },
    );

    const { css } = renderPage(document);

    // The title changes with its card, which takes the pointer for it.
    expect(css).toContain(
      '@media (hover:hover){.e1:hover .e2{color:var(--tx-color-tok_color_primary)}',
    );
    expect(css).toContain(
      '.e1:has(:focus-visible) .e2{color:var(--tx-color-tok_color_primary)}',
    );
    // Its border is drawn over it, and phones have none.
    expect(css).toContain(
      '@media (min-width:1024px){.e1:hover{border-color:transparent;outline:2px solid #ff0000;outline-offset:-2px}}',
    );
    expect(css).toContain('@media (max-width:599.98px){.e1:hover{}}');
  });

  it('gives a text its card’s color while the card is hovered', () => {
    const document = createPageDocument();
    document.nodes.push(
      {
        id: 'card',
        parentId: 'root',
        type: 'rectangle',
        text: '',
        layout: emptyLayout,
        width: { mode: 'hug' },
        height: { mode: 'hug' },
        appearance: { hover: { color: '#ff0000' } },
      },
      {
        id: 'title',
        parentId: 'card',
        type: 'text',
        variant: 'heading',
        text: 'Title',
        width: { mode: 'hug' },
        height: { mode: 'hug' },
        appearance: { color: '#0000ff', hover: { color: 'inherit' } },
      },
    );

    const { css } = renderPage(document);

    // The card opens nothing, but its title still follows it.
    expect(css).toContain('.e1:hover{color:#ff0000}');
    expect(css).toContain('.e1:hover .e2{color:inherit}');
    expect(css).toContain('.e1:has(:focus-visible) .e2{color:inherit}');
  });

  it('takes the border off a combined shape on hover', () => {
    expect(
      hoverPaint({
        id: 'shape',
        parentId: 'root',
        type: 'rectangle',
        operation: 'union',
        text: '',
        layout: emptyLayout,
        width: { mode: 'fixed', value: 10 },
        height: { mode: 'fixed', value: 10 },
        appearance: { borderWidth: 4, hover: { borderWidth: 0 } },
      }),
    ).toMatchObject({ strokeWidth: 0 });
  });

  it('positions free children absolutely and stacks flow children', () => {
    const document = landingPage();
    const card = document.nodes.find((node) => node.id === 'card')!;

    expect(nodeStyle(document, card)).toMatchObject({
      position: 'absolute',
      left: 40,
      top: 60,
      width: '400px',
    });

    if (card.type === 'rectangle') {
      card.layout = { ...card.layout, direction: 'vertical' };
    }

    const cta = document.nodes.find((node) => node.id === 'cta')!;
    delete cta.position;

    expect(nodeStyle(document, cta)).toMatchObject({
      position: 'relative',
      left: undefined,
    });
  });

  it('anchors absolute children and sizes fill and hug elements', () => {
    const document = landingPage();
    const card = document.nodes.find((node) => node.id === 'card')!;
    const cta = document.nodes.find((node) => node.id === 'cta')!;

    cta.position = {
      mode: 'absolute',
      x: 16,
      y: 8,
      horizontal: 'right',
      vertical: 'center',
    };
    expect(nodeStyle(document, cta)).toMatchObject({
      right: 16,
      left: undefined,
      top: 'calc(50% + 8px)',
      transform: 'translate(0, -50%)',
    });

    if (card.type === 'rectangle') {
      card.layout = { ...card.layout, direction: 'horizontal' };
    }

    delete cta.position;
    cta.width = { mode: 'fill' };
    cta.height = { mode: 'hug' };
    expect(nodeStyle(document, cta)).toMatchObject({
      flexGrow: 1,
      flexBasis: 0,
      width: 'auto',
      height: 'fit-content',
    });
  });
});

it('insets stretched elements from each side, and older ones evenly', () => {
  const document = createPageDocument();
  document.nodes.push(
    {
      id: 'both',
      parentId: 'root',
      type: 'rectangle',
      layout: emptyLayout,
      text: '',
      ...placedGeometry({ x: 0, y: 0, width: 10, height: 10 }),
      position: {
        mode: 'absolute',
        x: 100,
        y: 0,
        horizontal: 'stretch',
        vertical: 'top',
        right: 1100,
      },
    },
    {
      id: 'even',
      parentId: 'root',
      type: 'rectangle',
      layout: emptyLayout,
      text: '',
      ...placedGeometry({ x: 0, y: 0, width: 10, height: 10 }),
      position: {
        mode: 'absolute',
        x: 40,
        y: 0,
        horizontal: 'stretch',
        vertical: 'top',
      },
    },
  );
  const { css } = renderPage(document, { fillWindow: true });

  expect(css).toContain('left:100px;right:1100px');
  expect(css).toContain('left:40px;right:40px');
  // The root's children fill the window, for bottom and center pins.
  expect(css).toMatch(/\.e0\{[^}]*display:flex;flex-direction:column/);
  expect(css).toMatch(/\.c0\{[^}]*flex:1 0 auto/);
});

it('arranges a row in all of its minimum height', () => {
  const page = createPageDocument();
  const root = page.nodes[0]!;
  const { css } = renderPage({
    ...page,
    nodes: [
      root,
      {
        id: 'row',
        parentId: root.id,
        type: 'rectangle',
        text: '',
        layout: { ...emptyLayout, direction: 'horizontal', align: 'center' },
        width: { mode: 'hug' },
        height: { mode: 'hug', min: 44 },
        appearance: { borderWidth: 1 },
      },
    ],
  });

  // Without what the border takes.
  expect(css).toMatch(/\.c1\{[^}]*min-height:42px/);
});

describe('element states', () => {
  it('publishes the Ready design without what only other states show', () => {
    const page = createPageDocument();
    const root = page.nodes[0]!;
    const document: PageDocument = {
      ...page,
      nodes: [
        {
          ...root,
          states: [{ id: 'loading', kind: 'loading', name: 'Loading' }],
          stateOverrides: { loading: { appearance: { opacity: 0.5 } } },
        },
        {
          id: 'badge',
          parentId: root.id,
          type: 'text',
          variant: 'paragraph',
          text: 'Only while loading',
          width: { mode: 'hug' },
          height: { mode: 'hug' },
          showIn: { owner: root.id, states: ['loading'] },
        },
        {
          id: 'title',
          parentId: root.id,
          type: 'text',
          variant: 'paragraph',
          text: 'Always here',
          width: { mode: 'hug' },
          height: { mode: 'hug' },
        },
      ],
    };

    const { html } = renderPage(document);

    expect(html).toContain('Always here');
    expect(html).not.toContain('Only while loading');
  });
});
