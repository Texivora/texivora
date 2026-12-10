import { describe, expect, it } from 'vite-plus/test';
import {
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

  it('inlines the stylesheet without letting it close the style element', () => {
    const html = releasePreview(files, 'index.html');

    expect(html).toContain('<style>p{color:red}<\\/style><script></style>');
    expect(html).not.toContain('<link');
  });

  it('turns off links', () => {
    expect(releasePreview(files, 'index.html')).toContain(
      'a{pointer-events:none}',
    );
  });

  it('has nothing for a page the release does not contain', () => {
    expect(releasePreview(files, 'missing/index.html')).toBeUndefined();
  });
});
