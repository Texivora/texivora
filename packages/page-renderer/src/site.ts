import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';
import {
  type BaseSizeClass,
  type PageDocument,
  type ProjectTheme,
  pageRole,
  pageRoleOf,
  type ResolvedStates,
  rolePageDocument,
  rolePages,
} from '@texivora/kernel';
import { adaptsToSize, escapeHtml, renderPage } from './html';
import { themeStylesheet } from './theme';

/**
 * Bumped whenever output for the same document changes, so a release
 * records which renderer built it.
 */
export const rendererVersion = 15;

export type SitePage = {
  id: string;
  name: string;
  /** Empty for the home page. An item's page has its own after a slash. */
  slug: string;
  /** The item this is the page of, for a page made for each item. */
  item?: string | undefined;
  document: PageDocument;
  /** Overrides the page's default title. */
  title?: string | null;
  /** Overrides the site description for this page. */
  description?: string | null;
  /**
   * The state each element is in, for a page drawn with its data. Such a
   * page is rendered again when its data changes.
   */
  states?: ResolvedStates | undefined;
  /** Left out of the site, which answers its address as not found. */
  missing?: boolean | undefined;
};

export type SiteFile = { path: string; contentType: string; body: string };

/** A library image a release publishes, as its pages refer to it. */
export type SiteImage = { assetId: string; contentType: string };

const imageExtensions: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

/**
 * Where a release serves a library image, from the site's root. Page slugs
 * never start with an underscore, so no page can take it.
 */
export function siteImagePath(image: SiteImage) {
  return `_site/images/${image.assetId}.${imageExtensions[image.contentType] ?? 'bin'}`;
}

function pagePath(slug: string) {
  return slug ? `/${slug}/` : '/';
}

// Page slugs never start with an underscore, so no page's stylesheet can
// take the theme's path.
const themePath = '_site/_theme.css';

function pageKey(id: string, item: string | undefined) {
  return `${id}/${item ?? ''}`;
}

/**
 * Where a page's stylesheet is served. A page drawn with data names it by
 * its contents, so when the page is rendered again its old and new markup
 * each load the rules they were made with.
 */
function stylesheetPath(page: SitePage, css: string) {
  // Pages of one design share their rules, so they share the file.
  const name = page.slug.split('/')[0] || 'index';

  return page.states
    ? `_site/${name}.${bytesToHex(sha256(utf8ToBytes(css))).slice(0, 16)}.css`
    : `_site/${name}.css`;
}

// Pages fill the window. Phones lay out a page that doesn't adapt to size
// classes at the width of the frame it was designed in and scale it to fit,
// so a desktop page keeps its look. Desktop browsers ignore this and use the
// window's width.
function viewportWidth(document: PageDocument) {
  const root = document.nodes.find((node) => node.parentId === null)!;

  return root.width.mode === 'fixed' ? Math.round(root.width.value) : 1200;
}

function shell(options: {
  title: string;
  description: string;
  stylesheet: string | undefined;
  theme: boolean;
  /** The layout width phones use: a frame's width, or `device-width`. */
  width: number | 'device-width';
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
    options.theme ? `<link rel="stylesheet" href="/${themePath}">` : '',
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
 * release are dropped. Without its own Not found or Error page, a site gets the
 * default one. With a theme, its colors are written once to
 * `_site/_theme.css`, which every page loads before its own stylesheet.
 */
export function renderSite(site: {
  name: string;
  description: string;
  pages: SitePage[];
  theme?: ProjectTheme | undefined;
  /** The size class the pages' own values are for. Desktop by default. */
  base?: BaseSizeClass | undefined;
  /**
   * The library images the pages show. The caller publishes their bytes at
   * `siteImagePath`; images missing here are left out of the pages.
   */
  images?: SiteImage[] | undefined;
}): SiteFile[] {
  const { theme } = site;
  const base = site.base ?? 'expanded';
  const paths = new Map(
    site.pages.map((page) => [pageKey(page.id, page.item), page.slug]),
  );
  const images = new Map(
    (site.images ?? []).map((image) => [
      image.assetId,
      `/${siteImagePath(image)}`,
    ]),
  );
  const shown = site.pages.filter((page) => !page.missing);
  const home = site.pages.find((page) => page.slug === '');
  // A site always has something to show for an unknown address or a failure.
  const defaults = pageRole.options
    .filter((role) => !shown.some((page) => pageRoleOf(page.slug) === role))
    .map(
      (role): SitePage => ({
        id: rolePages[role].slug,
        name: rolePages[role].name,
        slug: rolePages[role].slug,
        document: rolePageDocument(role, home?.id ?? ''),
      }),
    );
  const files = [...shown, ...defaults].flatMap((page) => {
    const role = pageRoleOf(page.slug);

    const { html, css } = renderPage(page.document, {
      fillWindow: true,
      theme,
      base,
      states: page.states,
      imageSrc: (assetId) => images.get(assetId),
      pageHref: (pageId, item) => {
        const slug = paths.get(pageKey(pageId, item));

        return slug === undefined ? undefined : pagePath(slug);
      },
    });
    const stylesheet = stylesheetPath(page, css);

    return [
      {
        path: role
          ? rolePages[role].file
          : page.slug
            ? `${page.slug}/index.html`
            : 'index.html',
        contentType: 'text/html; charset=utf-8',
        body: shell({
          title:
            page.title ||
            (page.slug
              ? `${role ? rolePages[role].heading : page.name} · ${site.name}`
              : site.name),
          description: page.description || site.description,
          stylesheet,
          theme: theme !== undefined,
          // Pages laid out for phones use the phone's own width.
          width:
            base === 'compact' || adaptsToSize(page.document, base)
              ? 'device-width'
              : viewportWidth(page.document),
          body: html,
        }),
      },
      { path: stylesheet, contentType: 'text/css; charset=utf-8', body: css },
    ];
  });

  return [
    ...new Map(files.map((file) => [file.path, file])).values(),
    ...(theme
      ? [
          {
            path: themePath,
            contentType: 'text/css; charset=utf-8',
            body: themeStylesheet(theme),
          },
        ]
      : []),
  ];
}
