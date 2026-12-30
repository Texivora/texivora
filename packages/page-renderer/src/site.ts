import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';
import {
  type BaseSizeClass,
  type ColorScheme,
  type ElementDrawing,
  type FontFace,
  type FontFiles,
  type IconDrawing,
  type PackLicense,
  type PageDocument,
  type PluginAction,
  type ProjectTheme,
  pageIcons,
  pageRole,
  pageRoleOf,
  type ResolvedStates,
  rolePageDocument,
  rolePages,
  shareImageTag,
} from '@texivora/kernel';
import { fontStylesheet, siteFontPath } from './fonts';
import { adaptsToSize, escapeHtml, renderPage } from './html';
import { schemeScript } from './schemes';
import { themeStylesheet } from './theme';

/**
 * Bumped whenever output for the same document changes, so a release
 * records which renderer built it.
 */
export const rendererVersion = 24;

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
  /** Goes with links to this page, in place of the site's image. */
  image?: SiteImage | undefined;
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

/** What a site has in its head besides its name and description. */
export type SiteHead = {
  /** Shown in browser tabs. */
  icon?: SiteImage | undefined;
  /** Shown with links to the site, such as in messages. */
  image?: SiteImage | undefined;
  /** Whether search engines may list it. They may, unless this is false. */
  isListed?: boolean | undefined;
};

const imageExtensions: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

/** Where a release keeps the library images it shows. */
export const siteImagesDirectory = '_site/images/';

/**
 * Where a release serves a library image, from the site's root. Page slugs
 * never start with an underscore, so no page can take it.
 */
export function siteImagePath(
  image: SiteImage,
  directory = siteImagesDirectory,
) {
  return `${directory}${image.assetId}.${imageExtensions[image.contentType] ?? 'bin'}`;
}

function pagePath(slug: string) {
  return slug ? `/${slug}/` : '/';
}

// Page slugs never start with an underscore, so no page's stylesheet can
// take the theme's path.
const themePath = '_site/_theme.css';

/** Where a site with icons has the licenses they have to come with. */
export const iconLicensesPath = '_site/icon-licenses.txt';
/** The same for the fonts it serves. */
export const fontLicensesPath = '_site/font-licenses.txt';

function pageKey(id: string, item: string | undefined) {
  return `${id}/${item ?? ''}`;
}

/**
 * Where a page's stylesheet is served. A page drawn with data names it by
 * its contents, so when the page is rendered again its old and new markup
 * each load the rules they were made with.
 */
function stylesheetPath(page: SitePage, css: string) {
  // Pages of one design share their rules, so all items share the file.
  const address =
    page.item === undefined
      ? page.slug
      : page.slug.slice(0, page.slug.lastIndexOf('/'));
  // An address has no underscores, so no two pages get the same name.
  const name = address.replaceAll('/', '_') || 'index';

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

/** The tags for a site's icon, its search results and links to it. */
function headTags(
  { icon, image, isListed }: SiteHead,
  { title, description }: { title: string; description: string },
) {
  return [
    isListed === false ? '<meta name="robots" content="noindex">' : '',
    icon
      ? `<link rel="icon" type="${escapeHtml(icon.contentType)}" href="/${siteImagePath(icon)}">`
      : '',
    ...(image
      ? [
          '<meta property="og:type" content="website">',
          `<meta property="og:title" content="${escapeHtml(title)}">`,
          description
            ? `<meta property="og:description" content="${escapeHtml(description)}">`
            : '',
          `${shareImageTag}/${siteImagePath(image)}">`,
          '<meta name="twitter:card" content="summary_large_image">',
        ]
      : []),
  ];
}

function shell(options: {
  title: string;
  description: string;
  head?: SiteHead | undefined;
  stylesheet: string;
  /** The page's own rules, when no file holds them. */
  style?: string | undefined;
  /** Whether a file has the theme's colors. */
  theme: boolean;
  /** Where the licenses are of what others made for it. */
  licenses: string[];
  /** The scheme it starts in, when visitors can choose another. */
  scheme?: ColorScheme | undefined;
  /** The layout width phones use: a frame's width, or `device-width`. */
  width: number | 'device-width';
  body: string;
}) {
  return [
    '<!doctype html>',
    options.scheme
      ? `<html lang="en" data-scheme="${options.scheme}">`
      : '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    `<meta name="viewport" content="width=${options.width}">`,
    `<title>${escapeHtml(options.title)}</title>`,
    options.description
      ? `<meta name="description" content="${escapeHtml(options.description)}">`
      : '',
    ...headTags(options.head ?? {}, options),
    options.scheme ? `<script>${schemeScript}</script>` : '',
    options.theme ? `<link rel="stylesheet" href="/${themePath}">` : '',
    options.style === undefined
      ? `<link rel="stylesheet" href="/${options.stylesheet}">`
      : `<style>${options.style}</style>`,
    ...options.licenses.map((path) => `<link rel="license" href="/${path}">`),
    '</head>',
    `<body>${options.body}</body>`,
    '</html>',
  ]
    .filter(Boolean)
    .join('\n');
}

type SiteDetails = {
  name: string;
  description: string;
  head?: SiteHead | undefined;
  theme?: ProjectTheme | undefined;
  /** The size class the pages' own values are for. Desktop by default. */
  base?: BaseSizeClass | undefined;
  /**
   * The library images the pages show. The caller publishes their bytes at
   * `siteImagePath`; images missing here are left out of the pages.
   */
  images?: SiteImage[] | undefined;
  /** What each icon the pages show draws, by its `iconKey`. */
  icons?: ReadonlyMap<string, IconDrawing> | undefined;
  /** The licenses of the packs those icons come from. */
  iconLicenses?: readonly PackLicense[] | undefined;
  /**
   * The fonts its text uses. The caller publishes their files at
   * `siteFontPath`.
   */
  fonts?: readonly FontFiles[] | undefined;
  /** The licenses of those fonts. */
  fontLicenses?: readonly PackLicense[] | undefined;
  /** What the actions of plugins do that its pages use, by their key. */
  pluginActions?: ReadonlyMap<string, PluginAction> | undefined;
  /** What the elements of plugins on its pages draw, by their key. */
  elements?: ReadonlyMap<string, ElementDrawing> | undefined;
};

/** The scheme a site starts in, if something on it lets visitors choose. */
function startingScheme({
  theme,
  pluginActions,
}: Pick<SiteDetails, 'theme' | 'pluginActions'>) {
  return pluginActions?.size ? theme?.colorScheme : undefined;
}

function siteFontAddress(face: FontFace) {
  return `/${siteFontPath(face)}`;
}

/** What every page of a site loads: its fonts and the colors of its theme. */
function themeRules(
  site: Pick<SiteDetails, 'theme' | 'fonts' | 'pluginActions'>,
  fontSrc: (face: FontFace) => string | undefined,
) {
  return [
    fontStylesheet(site.fonts ?? [], fontSrc),
    site.theme
      ? themeStylesheet(site.theme, startingScheme(site) !== undefined)
      : '',
  ]
    .filter(Boolean)
    .join('\n');
}

/** What comes with a site for the packs or fonts that others made. */
function licenseFile(
  path: string,
  kind: string,
  licenses: readonly PackLicense[] = [],
): SiteFile[] {
  return licenses.length === 0
    ? []
    : [
        {
          path,
          contentType: 'text/plain; charset=utf-8',
          body: licenses
            .map(({ pack, text }) => `${kind} ${pack}\n\n${text.trim()}\n`)
            .join('\n\n'),
        },
      ];
}

/** One page's markup, rules and the document around them. */
function drawPage(
  site: Omit<SiteDetails, 'images'>,
  page: SitePage,
  images: ReadonlyMap<string, string>,
  slugOf: (pageId: string, item: string | undefined) => string | undefined,
) {
  const base = site.base ?? 'expanded';
  const role = pageRoleOf(page.slug);
  const { html, css } = renderPage(page.document, {
    fillWindow: true,
    theme: site.theme,
    base,
    states: page.states,
    imageSrc: (assetId) => images.get(assetId),
    icons: site.icons,
    pluginActions: site.pluginActions,
    elements: site.elements,
    pageHref: (pageId, item) => {
      const slug = slugOf(pageId, item);

      return slug === undefined ? undefined : pagePath(slug);
    },
  });
  const stylesheet = stylesheetPath(page, css);

  return {
    css,
    stylesheet,
    body: (style?: string, alone = false) =>
      shell({
        title:
          page.title ||
          (page.slug
            ? `${role ? rolePages[role].heading : page.name} · ${site.name}`
            : site.name),
        description: page.description || site.description,
        // Alone, it can fetch nothing, and nobody shares it.
        head: alone
          ? undefined
          : { ...site.head, image: page.image ?? site.head?.image },
        stylesheet,
        style,
        theme: !alone && themeRules(site, siteFontAddress) !== '',
        scheme: startingScheme(site),
        licenses: alone
          ? []
          : [
              ...(site.iconLicenses?.length &&
              pageIcons(page.document).length > 0
                ? [iconLicensesPath]
                : []),
              ...(site.fontLicenses?.length ? [fontLicensesPath] : []),
            ],
        // Pages laid out for phones use the phone's own width.
        width:
          base === 'compact' || adaptsToSize(page.document, base)
            ? 'device-width'
            : viewportWidth(page.document),
        body: html,
      }),
  };
}

/** Rules as they can be in a `<style>`: nothing in them ends the element. */
function inlineStyle(css: string) {
  return css.replaceAll('</', '<\\/');
}

function imagePaths(images: readonly SiteImage[] = []) {
  return new Map(
    images.map((image) => [image.assetId, `/${siteImagePath(image)}`]),
  );
}

/**
 * Renders one page of a site for a single visit. Its rules are in the markup,
 * as no file of the release holds them, and are returned too, so a content
 * security policy can allow exactly them. `slugOf` says where links lead.
 */
export function renderVisitedPage(
  site: Omit<SiteDetails, 'images'> & {
    page: SitePage;
    /** Where each image it can show is served from, by its ID. */
    images: ReadonlyMap<string, string>;
    slugOf: (pageId: string, item: string | undefined) => string | undefined;
  },
) {
  const { css, body } = drawPage(site, site.page, site.images, site.slugOf);
  const style = inlineStyle(css);

  return { body: body(style), style };
}

/**
 * Renders one page for a browser that can fetch nothing: the theme and the
 * page's rules are in its markup. `images` says what each image's `src` is.
 */
export function renderPageAlone({
  page,
  images,
  fontSrc = () => undefined,
  ...site
}: Omit<SiteDetails, 'images'> & {
  page: SitePage;
  images: ReadonlyMap<string, string>;
  /** What each file of a font is, as a `data:` address. */
  fontSrc?: (face: FontFace) => string | undefined;
}) {
  // Links lead nowhere, but words with one still look like links.
  const { css, body } = drawPage(site, page, images, () => '');
  const theme = themeRules(site, fontSrc);

  return body(inlineStyle([theme, css].filter(Boolean).join('\n')), true);
}

/**
 * Renders every page of a release to the static files a site serves.
 * Page actions link between these pages by slug; links to pages outside the
 * release are dropped. A page with an address of its own is served there, also
 * when an item's page would have the same one. Without its own Not found or Error page, a site gets the
 * default one. The fonts and the colors of a theme are written once to
 * `_site/_theme.css`, which every page loads before its own stylesheet.
 */
export function renderSite(
  site: SiteDetails & { pages: SitePage[] },
): SiteFile[] {
  const theme = themeRules(site, siteFontAddress);
  const paths = new Map(
    site.pages.map((page) => [pageKey(page.id, page.item), page.slug]),
  );
  const images = imagePaths(site.images);
  const own = new Set(
    site.pages.flatMap((page) => (page.item === undefined ? [page.slug] : [])),
  );
  const shown = site.pages.filter(
    (page) => !page.missing && (page.item === undefined || !own.has(page.slug)),
  );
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
    const { css, stylesheet, body } = drawPage(site, page, images, (id, item) =>
      paths.get(pageKey(id, item)),
    );

    return [
      {
        path: role
          ? rolePages[role].file
          : page.slug
            ? `${page.slug}/index.html`
            : 'index.html',
        contentType: 'text/html; charset=utf-8',
        body: body(),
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
            body: theme,
          },
        ]
      : []),
    ...licenseFile(iconLicensesPath, 'Icons from', site.iconLicenses),
    ...licenseFile(fontLicensesPath, 'Font', site.fontLicenses),
  ];
}
