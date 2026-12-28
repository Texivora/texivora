import { z } from 'zod';
import { itemPageAddress } from './sites';

/** The most redirects one site has. */
export const maximumRedirects = 500;

/** The most parts an address has for a redirect to be looked for. */
const maximumParts = 40;
const webAddress = /^https?:\/\//i;

/**
 * An address as redirects compare it: without slashes at its end or beside
 * each other, and in lowercase, since people write old links in many ways.
 */
function comparable(path: string) {
  return `/${path.split('/').filter(Boolean).join('/').toLowerCase()}`;
}

/** An address as people read it, or nothing when it cannot be read. */
function decoded(path: string) {
  try {
    return decodeURI(path);
  } catch {
    return undefined;
  }
}

/** Whether `*` is only the last part of an address, as in `/blog/*`. */
function endsInStar(address: string) {
  return address.indexOf('*') === address.length - 1 && address.endsWith('/*');
}

/**
 * The old address, such as `/blog/hello`, or `/blog/*` for all below `/blog`.
 * A whole web address can be pasted, of which only the path counts.
 */
export const redirectSource = z
  .string()
  .trim()
  .min(1, 'Enter the old address, such as /blog/hello.')
  .max(500, 'Use 500 characters or fewer.')
  .transform((value) => value.replace(/^https?:\/\/[^/?#]*/i, '') || '/')
  .refine(
    (value) => !/[?#]/.test(value),
    'Leave out everything from the ? or # on. Only the path counts.',
  )
  .transform((value) => comparable(decoded(value) ?? value))
  .refine((value) => value !== '/', 'The home page cannot be redirected.')
  .refine(
    (value) => !value.includes('*') || endsInStar(value),
    'Use * only at the end, after a slash, as in /blog/*.',
  )
  .refine(
    (value) => value.split('/').length <= maximumParts,
    'This address has too many parts.',
  );

/**
 * Where a redirect leads: an address on the site or on the web. A `/*` at its
 * end becomes what the old address had there.
 */
export const redirectTarget = z
  .string()
  .trim()
  .min(1, 'Enter the new address, such as /posts/hello.')
  .max(2000, 'Use 2,000 characters or fewer.')
  .refine(
    (value) =>
      value.startsWith('/')
        ? URL.canParse(value.replace(/^\/+/, '/'), 'https://site.invalid')
        : webAddress.test(value) && URL.canParse(value),
    'Start with a slash, as in /posts/hello, or with https:// for another site.',
  )
  .refine((value) => {
    if (value.startsWith('/') || !URL.canParse(value)) {
      return true;
    }

    const { username, password } = new URL(value);

    return !username && !password;
  }, 'Use a web address without a name or password in it.')
  .refine(
    (value) => !value.includes('*') || endsInStar(value),
    'Use * only at the end, after a slash, as in /posts/*.',
  )
  .transform((value) =>
    value.startsWith('/') ? value.replace(/^\/+/, '/') : value,
  );

/** One redirect of a site. */
export const siteRedirect = z
  .strictObject({ source: redirectSource, target: redirectTarget })
  .refine(
    ({ source, target }) => source.endsWith('/*') || !target.endsWith('/*'),
    {
      path: ['target'],
      error: 'The new address can only end in * if the old one does.',
    },
  );

export type SiteRedirect = z.infer<typeof siteRedirect>;

/**
 * The sources of the redirects that apply to a path, the closest first: the
 * path itself, then `/*` of each address above it.
 */
export function redirectSources(pathname: string) {
  const path = decoded(pathname);
  const parts = path === undefined ? [] : comparable(path).split('/').slice(1);

  if (parts.length === 0 || parts[0] === '' || parts.length > maximumParts) {
    return [];
  }

  return [
    `/${parts.join('/')}`,
    ...parts.map((_, index) =>
      ['', ...parts.slice(0, parts.length - 1 - index), '*'].join('/'),
    ),
  ];
}

/**
 * Where a redirect sends a visit to `url`, or undefined when that is the
 * address it came from. It keeps the visit's search parameters, unless the
 * new address has its own, and never leaves the site by what a visitor typed.
 */
export function redirectLocation({ source, target }: SiteRedirect, url: URL) {
  let address = target;

  if (target.endsWith('/*')) {
    const above = source.split('/').length - 2;
    const rest = url.pathname.split('/').filter(Boolean).slice(above);

    address = `${target.slice(0, -1)}${rest.join('/')}`;
  }

  const location = new URL(
    address.startsWith('/') ? `${url.origin}${address}` : address,
  );

  if (!location.search) {
    location.search = url.search;
  }

  return location.origin === url.origin &&
    comparable(location.pathname) === comparable(url.pathname)
    ? undefined
    : location.toString();
}

/** Whether a page answers a path, by the slugs that a site's pages have. */
function pageAnswers(path: string, slugs: ReadonlySet<string>) {
  const slug = path.slice(1);

  return (
    slug === '' ||
    slugs.has(slug) ||
    // An item's page is one part below the slug of the page made for each.
    slugs.has(
      itemPageAddress(slug.slice(0, Math.max(slug.lastIndexOf('/'), 0))),
    )
  );
}

/** Whether a site with these page slugs has a page at an address of its own. */
export function hasPageAt(
  pageSlugs: readonly (string | null)[],
  address: string,
) {
  const path = address.replace(/[?#].*$/, '');

  return (
    path.startsWith('/') &&
    pageAnswers(comparable(decoded(path) ?? path), slugSet(pageSlugs))
  );
}

/** An address below others that no redirect or page of the site has. */
function unusedPart(taken: readonly string[]) {
  let part = 'example';

  while (taken.some((address) => address.includes(part))) {
    part = `${part}-${part}`;
  }

  return part;
}

/** Stands in for the site's own address while redirects are followed. */
const anySite = 'https://site.invalid';

/**
 * Where a visit to an old address ends: at an address of the site, on another
 * site, or never, because it goes around in circles. A page ends it, so it
 * takes the slugs of the site's pages.
 */
function followRedirects(
  source: string,
  redirects: ReadonlyMap<string, SiteRedirect>,
  slugs: ReadonlySet<string>,
): { ends: 'here'; path: string } | { ends: 'elsewhere' | 'never' } {
  // One of the addresses below it that nothing else on the site answers.
  const visited = source.replace('*', () =>
    unusedPart([...redirects.keys(), ...slugs]),
  );
  let url = new URL(`${anySite}${visited}`);

  for (let step = 0; step <= redirects.size; step += 1) {
    const next = redirectSources(url.pathname).find((item) =>
      redirects.has(item),
    );

    if (!next) {
      return { ends: 'here', path: url.pathname };
    }

    const location = redirectLocation(redirects.get(next)!, url);

    if (!location) {
      return { ends: 'never' };
    }

    url = new URL(location);

    if (url.origin !== anySite) {
      return { ends: 'elsewhere' };
    }

    if (pageAnswers(comparable(decoded(url.pathname) ?? url.pathname), slugs)) {
      return { ends: 'here', path: url.pathname };
    }
  }

  return { ends: 'never' };
}

function bySource(redirects: readonly SiteRedirect[]) {
  return new Map(redirects.map((item) => [item.source, item] as const));
}

function slugSet(pageSlugs: readonly (string | null)[]) {
  return new Set(pageSlugs.filter((slug) => slug !== null));
}

/**
 * The first of `checked` that would send visitors around in circles through a
 * site's redirects, if there is one.
 */
export function loopingRedirect(
  redirects: readonly SiteRedirect[],
  pageSlugs: readonly (string | null)[],
  checked = redirects,
) {
  const all = bySource(redirects);
  const slugs = slugSet(pageSlugs);

  return checked.find(
    ({ source }) => followRedirects(source, all, slugs).ends === 'never',
  );
}

/**
 * The address of the site that visitors to an old address end up at through
 * all of its redirects, or undefined when they leave the site or go around in
 * circles. No page has to be there.
 */
export function redirectDestination(
  source: string,
  redirects: readonly SiteRedirect[],
  pageSlugs: readonly (string | null)[],
) {
  const result = followRedirects(
    source,
    bySource(redirects),
    slugSet(pageSlugs),
  );

  return result.ends === 'here' ? result.path : undefined;
}
