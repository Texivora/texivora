import { describe, expect, it } from 'vite-plus/test';
import { articleHtml, headingAnchors } from '../src/article';

describe('articles', () => {
  it('shows HTML as it was typed and refuses links that run code', () => {
    const html = articleHtml(
      [
        '<script>alert(1)</script> <b onclick="x()">raw</b>',
        '[a](javascript:alert(1)) [b](JavaScript&#58;alert(1)) [c](data:text/html,x) [d](vbscript:x)',
        '[e](https://example.com/"onmouseover="x)',
        '![<img src=x onerror=x()>](https://example.com/x.png)',
        '```"><script>\n</code><script>x()</script>\n```',
      ].join('\n\n'),
    );

    expect(html).not.toMatch(/<(?:script|b|img)\b/);
    expect(html.match(/<a [^>]*>/g)).toEqual([
      '<a href="https://example.com/%22onmouseover=%22x">',
    ]);
  });

  it('keeps links to the web, the site, a section, mail and phones', () => {
    const links = [
      'https://example.com/',
      '/about/team/',
      '#prices',
      'mailto:a@example.com',
      'tel:+123',
    ];
    const html = articleHtml(links.map((link) => `[x](${link})`).join(' '));

    expect([...html.matchAll(/href="([^"]*)"/g)].map(([, to]) => to)).toEqual(
      links,
    );
  });

  it('starts headings below the page’s own, with anchors nothing else has', () => {
    const html = articleHtml('# Prices\n\n## Prices\n\n###### Last', {
      anchor: headingAnchors(new Set(['prices'])),
    });

    expect(html).toContain('<h2 id="prices-2">Prices</h2>');
    expect(html).toContain('<h3 id="prices-3">Prices</h3>');
    expect(html).toContain('<h6 id="last">Last</h6>');
  });

  it('lines up columns without styles, which a site refuses', () => {
    const html = articleHtml('| a | b |\n| --- | --: |\n| 1 | 2 |');

    expect(html).toContain('<td class="right">2</td>');
    expect(html).not.toContain('style=');
  });
});
