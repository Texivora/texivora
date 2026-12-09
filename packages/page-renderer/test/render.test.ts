import { createPageDocument, type PageDocument } from '@texivora/kernel';
import { describe, expect, it } from 'vite-plus/test';
import { contentHeight, nodeStyle, renderPage, sectionId } from '../src/index';

function landingPage(): PageDocument {
  const document = createPageDocument();
  const root = document.nodes[0]!;

  if (root.type !== 'rectangle') {
    throw new Error('The starter root must be a rectangle.');
  }

  document.nodes[0] = { ...root, sizing: 'content' };
  document.nodes.push(
    {
      ...root,
      id: 'card',
      parentId: 'root',
      name: 'Pricing card',
      x: 40,
      y: 60,
      width: { value: 400, unit: 'px' },
      height: { value: 300, unit: 'px' },
      text: '',
      appearance: { fill: '#112233', radius: 12 },
      action: { type: 'url', url: '#footer' },
    },
    {
      ...root,
      id: 'cta',
      parentId: 'card',
      name: 'Buy now',
      x: 20,
      y: 200,
      width: { value: 160, unit: 'px' },
      height: { value: 48, unit: 'px' },
      text: 'Buy <now> & "save"',
      action: { type: 'page', pageId: '6f9619ff-8b86-4011-b42d-00c04fc964ff' },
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
      ...root,
      id: 'footer',
      parentId: 'root',
      name: 'Footer',
      x: 0,
      y: 2400,
      width: { value: 1200, unit: 'px' },
      height: { value: 200, unit: 'px' },
      text: '',
    },
  );

  return document;
}

describe('page renderer', () => {
  it('renders deterministic, escaped markup and styles', () => {
    const document = landingPage();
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

  it('anchors sections once and drops page links without a destination', () => {
    const document = landingPage();
    document.nodes.push({ ...document.nodes[4]!, id: 'footer-copy' });
    const { html } = renderPage(document);

    expect(html.match(/id="footer"/g)).toHaveLength(1);
    expect(html).toContain('id="pricing-card"');
    expect(html).not.toContain('aria-label="Buy now"');
    expect(sectionId('  Our Team! ')).toBe('our-team');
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
      card.layout = 'vertical';
    }

    expect(
      nodeStyle(document, document.nodes.find((node) => node.id === 'cta')!),
    ).toMatchObject({ position: 'relative', left: undefined });
  });
});
