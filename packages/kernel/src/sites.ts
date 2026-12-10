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

/** A published site's subdomain, as in `<slug>.texivora.app`. */
export const siteSlug = z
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
