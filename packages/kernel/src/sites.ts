import { z } from 'zod';

// Subdomains the platform keeps for itself.
const reservedSiteSlugs = new Set([
  'admin',
  'api',
  'app',
  'assets',
  'cdn',
  'docs',
  'help',
  'mail',
  'static',
  'status',
  'studio',
  'support',
  'www',
]);

// Reserved later than the others, where people's own domains point. A site that
// already has it keeps being served.
const domainsSlug = 'domains';

// `<slug>-v<number>` names one release of a site, so site slugs cannot end so.
const versionSuffix = /-v[0-9]+$/;

/**
 * Any site address that can be served, including ones chosen before version
 * addresses existed, which may end in -v and a number.
 */
const servedSiteSlug = z
  .string()
  .trim()
  .regex(
    /^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])$/,
    'Use 3–63 lowercase letters, numbers or hyphens, starting and ending with a letter or number.',
  )
  .refine(
    (value) => !reservedSiteSlugs.has(value),
    'That address is reserved.',
  );

/**
 * A new published site's subdomain, as in `<slug>.texivora.app`. It leaves
 * room for every release's version address within DNS's 63 characters.
 */
export const siteSlug = servedSiteSlug
  .refine((value) => value !== domainsSlug, 'That address is reserved.')
  .refine(
    (value) => value.length <= 52,
    'Use 52 characters or fewer, so every release has its own address.',
  )
  .refine(
    (value) => !versionSuffix.test(value),
    'Addresses ending in -v and a number are kept for release versions.',
  );

/**
 * The host label that serves one release of a site, as in
 * `<slug>-v3.texivora.app`, or undefined when it would be too long for DNS.
 */
export function releaseSiteLabel(slug: string, releaseNumber: number) {
  const label = `${slug}-v${releaseNumber}`;

  return label.length <= 63 ? label : undefined;
}

/**
 * What a host label can name: a site by its exact address, and, when it
 * ends in -v and a number, one release of another site. A site whose own
 * address looks like a version address is served there first.
 */
export function parseSiteLabel(label: string) {
  const exact = servedSiteSlug.safeParse(label);
  const version = /^(.+)-v([1-9][0-9]{0,8})$/.exec(label);
  const base = version ? servedSiteSlug.safeParse(version[1]) : undefined;

  if (!exact.success && !base?.success) {
    return undefined;
  }

  return {
    slug: exact.success ? exact.data : undefined,
    release:
      base?.success && version
        ? { slug: base.data, releaseNumber: Number(version[2]) }
        : undefined,
  };
}

const addressPart = '[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?';

/** One part of an address on a site, such as an item's own. */
export const pageSlug = z
  .string()
  .trim()
  .regex(
    new RegExp(`^${addressPart}$`),
    'Use up to 64 lowercase letters, numbers or hyphens, starting and ending with a letter or number.',
  );

/**
 * A page's address on its published site, as in `about` or `work/notes`.
 * Home has none. People often write the slashes around it, which it drops.
 */
export const pageAddress = z
  .string()
  .trim()
  .overwrite((address) => address.replace(/^\/+|\/+$/g, ''))
  .regex(
    new RegExp(`^${addressPart}(?:/${addressPart}){0,4}$`),
    'Use up to 5 parts with a slash between them. Each has up to 64 lowercase letters, numbers or hyphens, and starts and ends with a letter or number.',
  );

// What follows the slug of a page made for each item, where the item's own
// address goes. Slugs hold neither character, so no other page has it.
const itemParameter = '/:slug';

/** Where a page made for each item is served, as in `posts/:slug`. */
export function itemPageAddress(slug: string) {
  return `${slug}${itemParameter}`;
}

/** The slug people give a page, without the part each item fills in. */
export function pageAddressSlug(address: string) {
  return address.endsWith(itemParameter)
    ? address.slice(0, -itemParameter.length)
    : address;
}

/**
 * The page served at a site's own address: the one its app started with,
 * which has the app's ID, or the oldest page left once that is deleted.
 * `pages` are in the order they were made.
 */
export function homePageId(pages: readonly { id: string }[], partId: string) {
  return (pages.find(({ id }) => id === partId) ?? pages[0])?.id;
}

/** A page slug derived from a page name, used until an owner sets one. */
export function slugFromName(name: string) {
  const slug = name
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
    .replace(/-+$/, '');

  return slug || 'page';
}

/**
 * Gives each page of a site its address: without a pinned slug, a unique one
 * derived from its name. `pages` are in the order they were made.
 */
export function assignSlugs<
  Page extends {
    id: string;
    name: string;
    slug: string | null;
    /** For a page made for each item, what its address is made from. */
    itemsName: string | undefined;
  },
>(pages: Page[], homeId: string | undefined) {
  const used = new Set(pages.flatMap((page) => (page.slug ? [page.slug] : [])));

  return pages.map((page) => {
    // Home is served at `/`. A page that takes over as Home after the first
    // one was deleted gives up the path it had, in the same release.
    if (page.id === homeId) {
      return { ...page, assigned: '', isNew: false, unpin: !!page.slug };
    }

    if (page.slug) {
      return { ...page, assigned: page.slug, isNew: false, unpin: false };
    }

    const base = slugFromName(page.itemsName ?? page.name);

    function address(slug: string) {
      return page.itemsName === undefined ? slug : itemPageAddress(slug);
    }

    let candidate = address(base);

    for (let suffix = 2; used.has(candidate); suffix += 1) {
      candidate = address(`${base.slice(0, 60).replace(/-+$/, '')}-${suffix}`);
    }

    used.add(candidate);

    return { ...page, assigned: candidate, isNew: true, unpin: false };
  });
}

/**
 * Where one file of a release lives in the sites bucket. Studio writes
 * releases here and the sites Worker serves them, so both use this layout.
 */
export function releaseKey(projectId: string, releaseId: string, path: string) {
  return `sites/${projectId}/${releaseId}/${path}`;
}

/**
 * Where a file that a plugin keeps lives, by the name of its folder. Studio
 * writes them, and the sites Worker reads those that `site_files` lists.
 */
export function pluginFileKey(projectId: string, plugin: string, file: string) {
  return `projects/${projectId}/plugins/${plugin}/${file}`;
}

/**
 * Where what a release was made from lives, for releases that show live
 * data and are rendered again when it changes. The sites Worker serves only
 * `releaseKey` addresses, so visitors can never read it.
 */
export function releaseSourceKey(
  projectId: string,
  releaseId: string,
  path = 'source.json',
) {
  return `release-sources/${projectId}/${releaseId}/${path}`;
}

/** The start of the tag for the image that links to a site show. */
export const shareImageTag = '<meta property="og:image" content="';

/**
 * Whoever shows a link needs the whole address of its image. A site is served
 * at more than one, so the address is only known when it is asked for. Text on
 * a page is escaped, so nothing on it looks like the tag.
 */
export function withShareImageAt(html: string, origin: string) {
  return html.replace(`${shareImageTag}/`, () => `${shareImageTag}${origin}/`);
}
