import type { PageDocument } from '@texivora/kernel';
import { escapeHtml, renderPage } from './html';

/**
 * Bumped whenever output for the same document changes, so a release
 * records which renderer built it.
 */
export const rendererVersion = 5;

export type SitePage = {
  id: string;
  name: string;
  /** Empty for the home page. */
  slug: string;
  document: PageDocument;
  /** Overrides the page's default title. */
  title?: string | null;
  /** Overrides the site description for this page. */
  description?: string | null;
};

export type SiteFile = { path: string; contentType: string; body: string };

function pagePath(slug: string) {
  return slug ? `/${slug}/` : '/';
}

function stylesheetPath(slug: string) {
  return `_site/${slug || 'index'}.css`;
}

// Pages fill the window, but phones lay a page out at the width of the frame
// it was designed in and scale it to fit, until pages can adapt by size class.
// Desktop browsers ignore this and use the window's width.
function viewportWidth(document: PageDocument) {
  const root = document.nodes.find((node) => node.parentId === null)!;

  return root.width.mode === 'fixed' ? Math.round(root.width.value) : 1200;
}

function shell(options: {
  title: string;
  description: string;
  stylesheet: string | undefined;
  width: number;
  body: string;
}) {
  return [
    '<!doctype html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    `<meta name="viewport" content="width=${options.width}">`,
    `<title>${escapeHtml(options.title)}</title>`,
    options.description
      ? `<meta name="description" content="${escapeHtml(options.description)}">`
      : '',
    options.stylesheet
      ? `<link rel="stylesheet" href="/${options.stylesheet}">`
      : '',
    '</head>',
    `<body>${options.body}</body>`,
    '</html>',
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * Renders every page of a release to the static files a site serves.
 * Page actions link between these pages by slug; links to pages outside the
 * release are dropped.
 */
export function renderSite(site: {
  name: string;
  description: string;
  pages: SitePage[];
}): SiteFile[] {
  const paths = new Map(site.pages.map((page) => [page.id, page.slug]));
  const files = site.pages.flatMap((page) => {
    const stylesheet = stylesheetPath(page.slug);
    const { html, css } = renderPage(page.document, {
      fillWindow: true,
      pageHref: (pageId) => {
        const slug = paths.get(pageId);

        return slug === undefined ? undefined : pagePath(slug);
      },
    });

    return [
      {
        path: page.slug ? `${page.slug}/index.html` : 'index.html',
        contentType: 'text/html; charset=utf-8',
        body: shell({
          title:
            page.title ||
            (page.slug ? `${page.name} · ${site.name}` : site.name),
          description: page.description || site.description,
          stylesheet,
          width: viewportWidth(page.document),
          body: html,
        }),
      },
      { path: stylesheet, contentType: 'text/css; charset=utf-8', body: css },
    ];
  });

  return [
    ...files,
    {
      path: '404.html',
      contentType: 'text/html; charset=utf-8',
      body: shell({
        title: `Page not found · ${site.name}`,
        description: '',
        stylesheet: undefined,
        width: 1200,
        body: `<main><h1>Page not found</h1><p><a href="/">Go to ${escapeHtml(site.name)}</a></p></main>`,
      }),
    },
  ];
}
