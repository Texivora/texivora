import { describe, expect, it } from 'vite-plus/test';
import { readDetails } from '../src/details';
import { pageAt } from '../src/parts';

const from = 'https://www.example.com/posts/one';

describe('what a page says about itself', () => {
  it('is what it has for other sites, before what is for browsers', () => {
    const html = `
      <title>One | Example</title>
      <meta name="description" content="For search engines">
      <meta property="og:title" content=" One &amp;
        only ">
      <meta property="og:description" content="For other sites">
      <meta property="og:site_name" content="Example">
      <meta property="og:image" content="/share.png">
      <link rel="icon" type="image/svg+xml" href="/icon.svg">
      <link rel="icon" sizes="16x16" href="/small.png">
      <link rel="shortcut icon" href="/favicon.ico">
      <link rel="apple-touch-icon" href="/large.png">`;

    expect(readDetails(html, from)).toEqual({
      title: 'One & only',
      description: 'For other sites',
      site: 'Example',
      images: ['https://www.example.com/share.png'],
      icons: [
        'https://www.example.com/large.png',
        'https://www.example.com/small.png',
      ],
    });
  });

  it('falls back to its title and address, and counts from its base', () => {
    const html = `
      <base href="https://cdn.example.com/a/">
      <title>One</title>
      <meta property="og:title" content="">
      <meta name="twitter:image" content="b.png">
      <svg><title>Logo</title></svg>`;

    expect(readDetails(html, from)).toEqual({
      title: 'One',
      description: undefined,
      site: 'example.com',
      images: ['https://cdn.example.com/a/b.png'],
      icons: [],
    });
  });
});

it('only asks about pages, and once for all places on one', () => {
  expect(pageAt('https://example.com/a#b')).toBe('https://example.com/a');
  expect(pageAt('mailto:someone@example.com')).toBeUndefined();
  expect(pageAt('A title')).toBeUndefined();
  expect(pageAt(null)).toBeUndefined();
});
