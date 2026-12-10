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

// `<slug>-v<number>` names one release of a site, so site slugs cannot end so.
const versionSuffix = /-v[0-9]+$/;

/** A published site's subdomain, as in `<slug>.texivora.app`. */
export const siteSlug = z
  .string()
  .trim()
  .regex(
    /^[a-z0-9](?:[a-z0-9-]{1,61}[a-z0-9])$/,
    'Use 3–63 lowercase letters, numbers or hyphens, starting and ending with a letter or number.',
  )
  .refine((value) => !reservedSiteSlugs.has(value), 'That address is reserved.')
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
 * The site and, for a release address, the release number a host label
 * names. Labels that are neither name nothing.
 */
export function parseSiteLabel(label: string) {
  const version = /^(.+)-v([1-9][0-9]{0,8})$/.exec(label);

  if (version) {
    const slug = siteSlug.safeParse(version[1]);

    return slug.success
      ? { slug: slug.data, releaseNumber: Number(version[2]) }
      : undefined;
  }

  const slug = siteSlug.safeParse(label);

  return slug.success
    ? { slug: slug.data, releaseNumber: undefined }
    : undefined;
}

/** One page's path segment on its published site. Home has no slug. */
export const pageSlug = z
  .string()
  .trim()
  .regex(
    /^[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?$/,
    'Use up to 64 lowercase letters, numbers or hyphens, starting and ending with a letter or number.',
  );

/** A page's title in search results and browser tabs. Empty uses the default. */
export const pageTitle = z.string().trim().max(100);

/** A page's summary in search results. Empty uses the project description. */
export const pageDescription = z.string().trim().max(300);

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
 * Where one file of a release lives in the sites bucket. Studio writes
 * releases here and the sites Worker serves them, so both use this layout.
 */
export function releaseKey(projectId: string, releaseId: string, path: string) {
  return `sites/${projectId}/${releaseId}/${path}`;
}
