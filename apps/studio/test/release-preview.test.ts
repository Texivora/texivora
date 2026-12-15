import { describe, expect, it } from 'vite-plus/test';
import {
  releaseLink,
  releasePages,
  releasePreview,
} from '../src/routes/_studio/projects/-utils/release-preview';

describe('releasePages', () => {
  it('lists the home page first and the not-found page last', () => {
    expect(
      releasePages([
        { path: '404.html' },
        { path: 'pricing/index.html' },
        { path: '_site/index.css' },
        { path: 'index.html' },
        { path: 'about/index.html' },
      ]),
    ).toEqual([
      'index.html',
      'about/index.html',
      'pricing/index.html',
      '404.html',
    ]);
  });
});

describe('releasePreview', () => {
  const files = [
    {
      path: 'index.html',
      body: '<!doctype html>\n<head>\n<link rel="stylesheet" href="/_site/index.css">\n</head>\n<body><a href="/about/">About</a></body>',
    },
    { path: '_site/index.css', body: 'p{color:red}</style><script>' },
  ];

  it('loads published images from the release', () => {
    const assetId = '0b6a4c1e-2f3d-4e5f-8a9b-0c1d2e3f4a5b';
    const html = releasePreview(
      [
        {
          path: 'index.html',
          body: `<body><img class="i1" src="/_site/images/${assetId}.png" alt=""></body>`,
        },
      ],
      'index.html',
      (file) => `/api/projects/p/apps/a/releases/r/images/${file}`,
    );

    expect(html).toContain(
      `src="/api/projects/p/apps/a/releases/r/images/${assetId}.png"`,
    );
  });

  it('inlines the stylesheet without letting it close the style element', () => {
    const html = releasePreview(files, 'index.html');

    expect(html).toContain('<style>p{color:red}<\\/style><script></style>');
    expect(html).not.toContain('<link');
  });

  it('keeps links working', () => {
    expect(releasePreview(files, 'index.html')).not.toContain('pointer-events');
  });

  it('has nothing for a page the release does not contain', () => {
    expect(releasePreview(files, 'missing/index.html')).toBeUndefined();
  });
});

describe('releaseLink', () => {
  const pages = ['index.html', 'about/index.html', '404.html'];

  it('opens pages of the release, or its not-found page', () => {
    expect(releaseLink('/', pages)).toEqual({
      type: 'page',
      path: 'index.html',
    });
    expect(releaseLink('/about/?a=1#team', pages)).toEqual({
      type: 'page',
      path: 'about/index.html',
    });
    expect(releaseLink('/missing/', pages)).toEqual({
      type: 'page',
      path: '404.html',
    });
  });

  it('scrolls to sections and opens other addresses outside', () => {
    expect(releaseLink('#team', pages)).toEqual({
      type: 'section',
      id: 'team',
    });
    expect(releaseLink('https://example.com', pages)).toEqual({
      type: 'external',
      href: 'https://example.com',
    });
    expect(releaseLink('mailto:a@example.com', pages)?.type).toBe('external');
  });

  it('leads nowhere for unsafe addresses', () => {
    expect(releaseLink('javascript:alert(1)', pages)).toBeUndefined();
    expect(releaseLink('//evil.example', pages)).toBeUndefined();
    expect(releaseLink('#', pages)).toBeUndefined();
  });
});
