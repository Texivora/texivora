import {
  pluginFileKey,
  redirectLocation,
  redirectSources,
  releaseKey,
  releaseSiteLabel,
  rolePages,
  type SiteRedirect,
  withShareImageAt,
} from '@texivora/kernel';
import { releasePath, siteFromHost } from './paths';
import {
  findVisit,
  isOldVisitImage,
  renderedVisit,
  type VisitCache,
} from './visits';

export type SitesEnv = {
  DB: D1Database;
  SITES: R2Bucket;
  /** What Studio keeps. Only what `site_files` lists is ever read from it. */
  FILES: R2Bucket;
  SITES_DOMAIN: string;
};

export type ServedRelease = {
  projectId: string;
  releaseId: string;
  /** 1 when the release is the site's live one, as SQLite returns it. */
  live: number;
  /** 1 when it shows live data, which only the live release follows. */
  liveData: number;
};

/**
 * The hash of each version of the script that lets visitors choose how a site
 * looks, `schemeScript` of the page renderer. A site keeps the one it was
 * published with, so none is ever taken out.
 */
export const schemeScriptHashes = [
  'o2wBk3bCEFre/OMiD6wQkc6eLKDVj/mC+D8q5VgqdDI=',
];

/**
 * Published pages contain no forms or frames, so the policy allows only their
 * own images, fonts and styles: stylesheets, and in a page rendered for a visit, the
 * styles whose hash is `styleHash`. The one script that a page can have is
 * Texivora's own.
 */
function contentPolicy(styleHash?: string) {
  const styles = styleHash ? `'self' 'sha256-${styleHash}'` : "'self'";

  const scripts = schemeScriptHashes
    .map((hash) => `'sha256-${hash}'`)
    .join(' ');

  return `default-src 'none'; script-src ${scripts}; style-src ${styles}; img-src 'self' data:; font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`;
}

const securityHeaders = {
  'Content-Security-Policy': contentPolicy(),
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};
const platformNotFound =
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Site not found</title></head><body><h1>Site not found</h1><p>No published site lives at this address.</p></body></html>';

const platformError =
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Something went wrong</title></head><body><h1>Something went wrong</h1><p>This site could not be loaded. Try again in a moment.</p></body></html>';

// A site is a site target. It is published only while its app is not
// archived, its workspace exists and it has a live release.
const sites = `part_targets
       JOIN project_parts
         ON project_parts.id = part_targets.part_id
        AND project_parts.application_id = part_targets.application_id
       JOIN applications ON applications.id = part_targets.application_id
       JOIN workspaces ON workspaces.id = applications.workspace_id`;
const publishedSite = `part_targets.platform = 'site'
         AND part_targets.live_release_id IS NOT NULL
         AND project_parts.archived_at IS NULL
         AND workspaces.deleted_at IS NULL`;

/**
 * The release a host serves: the live release, or for a version address
 * another release of the same site. Versions are served only while the site
 * is published, so unpublishing takes every address down.
 */
function findRelease(
  db: D1Database,
  site: { slug: string; releaseNumber: number | undefined },
) {
  const query =
    site.releaseNumber === undefined
      ? db
          .prepare(
            `SELECT part_targets.application_id AS projectId,
              project_releases.id AS releaseId, 1 AS live,
              project_releases.collections IS NOT NULL AS liveData
       FROM ${sites}
       JOIN project_releases
         ON project_releases.id = part_targets.live_release_id
        AND project_releases.target_id = part_targets.id
       WHERE part_targets.site_slug = ? AND ${publishedSite}`,
          )
          .bind(site.slug)
      : db
          .prepare(
            `SELECT part_targets.application_id AS projectId,
              project_releases.id AS releaseId,
              project_releases.id = part_targets.live_release_id AS live,
              project_releases.collections IS NOT NULL AS liveData
       FROM ${sites}
       JOIN project_releases
         ON project_releases.target_id = part_targets.id
        AND project_releases.number = ?
       WHERE part_targets.site_slug = ? AND ${publishedSite}`,
          )
          .bind(site.releaseNumber, site.slug);

  return query.first<ServedRelease>();
}

/**
 * Where a site is now that had an address before, as the name of its host. An
 * address of one of its versions leads to that version.
 */
async function findMoved(
  db: D1Database,
  site: NonNullable<ReturnType<typeof siteFromHost>>,
) {
  const { results } = await db
    .prepare(
      `SELECT former_site_slugs.slug AS former, part_targets.site_slug AS slug
       FROM ${sites}
       JOIN former_site_slugs ON former_site_slugs.target_id = part_targets.id
       WHERE former_site_slugs.slug IN (?, ?) AND ${publishedSite}`,
    )
    .bind(site.slug ?? null, site.release?.slug ?? null)
    .all<{ former: string; slug: string }>();
  const exact = results.find(({ former }) => former === site.slug);

  if (exact) {
    return exact.slug;
  }

  const versioned = results.find(({ former }) => former === site.release?.slug);

  return (
    versioned &&
    site.release &&
    releaseSiteLabel(versioned.slug, site.release.releaseNumber)
  );
}

/**
 * The live release of the site that proved a domain and has it connected. One
 * whose proof went missing is still served, until its grace period ends.
 */
function findDomainRelease(db: D1Database, domain: string) {
  return db
    .prepare(
      `SELECT part_targets.application_id AS projectId,
              project_releases.id AS releaseId, 1 AS live,
              project_releases.collections IS NOT NULL AS liveData
       FROM ${sites}
       JOIN site_domains ON site_domains.target_id = part_targets.id
       JOIN project_releases
         ON project_releases.id = part_targets.live_release_id
        AND project_releases.target_id = part_targets.id
       WHERE site_domains.domain = ?
         AND site_domains.status IN ('live', 'failing')
         AND ${publishedSite}`,
    )
    .bind(domain)
    .first<ServedRelease>();
}

function respond(
  request: Request,
  status: number,
  body: BodyInit | null,
  headers: Record<string, string>,
) {
  return new Response(request.method === 'HEAD' ? null : body, {
    status,
    headers: { ...securityHeaders, ...headers },
  });
}

function notFound(request: Request) {
  return respond(request, 404, platformNotFound, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
  });
}

/**
 * Where a site's redirects send an address, if one of them applies. The
 * closest one does: the address itself comes before `/*` of one above it.
 */
async function findRedirect(db: D1Database, live: ServedRelease, url: URL) {
  const sources = redirectSources(url.pathname);

  if (sources.length === 0) {
    return undefined;
  }

  const { results } = await db
    .prepare(
      `SELECT source, target FROM site_redirects
       WHERE target_id = (SELECT target_id FROM project_releases WHERE id = ?)
         AND source IN (${sources.map(() => '?').join(', ')})`,
    )
    .bind(live.releaseId, ...sources)
    .all<SiteRedirect>();
  const source = sources.find((item) =>
    results.some((redirect) => redirect.source === item),
  );
  const redirect = results.find((item) => item.source === source);

  return redirect && redirectLocation(redirect, url);
}

/** Files that browsers show by themselves, and that hold nothing to run. */
const shownTypes = new Set([
  'application/pdf',
  'image/avif',
  'image/gif',
  'image/jpeg',
  'image/png',
  'image/webp',
  'text/plain',
]);

/**
 * A file that the owner of a site put on it besides its pages. It is asked for
 * each time, so one that was replaced or taken back is so at once.
 */
async function findSiteFile(
  request: Request,
  env: SitesEnv,
  { projectId }: ServedRelease,
  path: string,
) {
  const found = await env.DB.prepare(
    `SELECT plugin, content, content_type AS contentType FROM site_files
     WHERE application_id = ? AND path = ?`,
  )
    .bind(projectId, path)
    .first<{ plugin: string; content: string; contentType: string }>();

  if (!found) {
    return undefined;
  }

  const { plugin, content, contentType } = found;
  const isShown = shownTypes.has(contentType);
  const etag = `"${content}"`;
  const headers = {
    'Content-Type':
      contentType === 'text/plain' ? 'text/plain; charset=utf-8' : contentType,
    'Content-Disposition': isShown ? 'inline' : 'attachment',
    // What draws a PDF in a browser does not work with more than this.
    ...(contentType === 'application/pdf' && {
      'Content-Security-Policy': "frame-ancestors 'none'",
    }),
    'Cache-Control': 'public, max-age=0, must-revalidate',
    ETag: etag,
  };

  if (request.headers.get('If-None-Match') === etag) {
    return respond(request, 304, null, headers);
  }

  const file = await env.FILES.get(pluginFileKey(projectId, plugin, content));

  return file ? respond(request, 200, file.body, headers) : undefined;
}

/**
 * What an address without a page answers: where a redirect leads, or the
 * release's Not found page. Only these requests look for redirects, so a page
 * always comes before one and never waits for it.
 */
async function releaseNotFound(
  request: Request,
  env: SitesEnv,
  live: ServedRelease,
  url: URL,
) {
  const location = await findRedirect(env.DB, live, url);

  if (location) {
    return respond(request, 301, null, {
      Location: location,
      // Asked for again each time, so changing one works for everybody.
      'Cache-Control': 'public, max-age=0, must-revalidate',
    });
  }

  const page = await env.SITES.get(
    releaseKey(live.projectId, live.releaseId, rolePages.notFound.file),
  );

  if (!page) {
    return notFound(request);
  }

  return respond(request, 404, page.body, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
  });
}

/** The release's Error page, for a request that failed in the platform. */
async function releaseError(
  request: Request,
  env: SitesEnv,
  live: ServedRelease,
) {
  // What failed may fail again, so the platform's own page is the last resort.
  const page = await env.SITES.get(
    releaseKey(live.projectId, live.releaseId, rolePages.error.file),
  ).catch(() => null);

  return failed(request, page?.body);
}

function failed(request: Request, body: BodyInit = platformError) {
  return respond(request, 500, body, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
  });
}

/** Where a certificate authority looks for proof of a domain. */
const certificateChecks = [
  '/.well-known/acme-challenge/',
  '/.well-known/pki-validation/',
];

/**
 * Whether Cloudflare has to answer a request, to get a certificate for a
 * domain. It does so from the start, before a site is served there.
 */
async function isCertificateCheck(db: D1Database, url: URL) {
  if (!certificateChecks.some((path) => url.pathname.startsWith(path))) {
    return false;
  }

  const domain = await db
    .prepare(
      "SELECT 1 FROM site_domains WHERE domain = ? AND status <> 'unproven'",
    )
    .bind(url.hostname)
    .first();

  return domain !== null;
}

/** The live release at a site's own address, ours or its owner's. */
async function findLiveRelease(
  db: D1Database,
  hostname: string,
  site: ReturnType<typeof siteFromHost>,
) {
  if (!site) {
    return findDomainRelease(db, hostname.replace(/\.$/, ''));
  }

  return site.slug
    ? findRelease(db, { slug: site.slug, releaseNumber: undefined })
    : null;
}

/**
 * Serves one request for a published site. Only releases of the site the
 * host names are readable: the live one, or the one a version address names.
 * Responses never set cookies. `cache` keeps pages rendered for a visit.
 */
export async function serveSite(
  request: Request,
  env: SitesEnv,
  cache?: VisitCache,
) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return respond(request, 405, null, { Allow: 'GET, HEAD' });
  }

  const url = new URL(request.url);
  const site = siteFromHost(url.hostname, env.SITES_DOMAIN);

  if (!site && (await isCertificateCheck(env.DB, url))) {
    return fetch(request);
  }

  // A site published before version addresses existed may have a slug that
  // ends in -v<n>. Its own address wins; new slugs cannot end that way.
  const exact = await findLiveRelease(env.DB, url.hostname, site);
  const version =
    !exact && site?.release ? await findRelease(env.DB, site.release) : null;
  const live = exact ?? version;

  if (!live) {
    const label = site && (await findMoved(env.DB, site));

    if (!label) {
      return notFound(request);
    }

    const moved = new URL(url);
    moved.hostname = `${label}.${env.SITES_DOMAIN}`;

    return respond(request, 301, null, {
      Location: moved.toString(),
      // Asked for again each time, since a site can move back.
      'Cache-Control': 'public, max-age=0, must-revalidate',
    });
  }

  // The live release has no version in its address. Its version address
  // sends visitors to the main one, until another release goes live. So does
  // an earlier release that shows live data: it is not rendered again when
  // an item is taken back, and must not keep showing it.
  if (version && site?.release && (live.live || live.liveData)) {
    const main = new URL(url);
    main.hostname = `${site.release.slug}.${env.SITES_DOMAIN}`;

    return respond(request, 307, null, {
      Location: main.toString(),
      'Cache-Control': 'no-store',
    });
  }

  try {
    return await serveFile(request, env, live, url, cache);
  } catch (error) {
    // Logged for us; the visitor gets the site's own page.
    console.error(error);

    return releaseError(request, env, live);
  }
}

/** One file of a release, or its Not found page. */
async function serveFile(
  request: Request,
  env: SitesEnv,
  live: ServedRelease,
  url: URL,
  cache: VisitCache | undefined,
) {
  const path = releasePath(url.pathname);

  if (!path || (await isOldVisitImage(env, live, path))) {
    return releaseNotFound(request, env, live, url);
  }

  const [file, visit] = await Promise.all([
    env.SITES.get(releaseKey(live.projectId, live.releaseId, path)),
    findVisit(env, live, path, url.searchParams),
  ]);

  if (visit) {
    await file?.body.cancel();

    return servePage(request, env, live, url, visit, cache);
  }

  if (!file) {
    // A page always comes before one, as it does before a redirect.
    return (
      (await findSiteFile(request, env, live, path)) ??
      releaseNotFound(request, env, live, url)
    );
  }

  // The release is part of the tag, so publishing again changes every ETag
  // and browsers fetch the new release on their next request.
  const etag = `"${live.releaseId}-${file.etag}"`;
  const headers = {
    'Content-Type':
      file.httpMetadata?.contentType ?? 'application/octet-stream',
    'Cache-Control': 'public, max-age=0, must-revalidate',
    ETag: etag,
  };

  if (request.headers.get('If-None-Match') === etag) {
    return respond(request, 304, null, headers);
  }

  if (request.method === 'HEAD' || !headers['Content-Type'].includes('html')) {
    return respond(request, 200, file.body, headers);
  }

  const html = await file.text();

  return respond(request, 200, withShareImageAt(html, url.origin), headers);
}

/** A page rendered for this visit, or the page that says why it is not. */
async function servePage(
  request: Request,
  env: SitesEnv,
  live: ServedRelease,
  url: URL,
  visit: NonNullable<Awaited<ReturnType<typeof findVisit>>>,
  cache: VisitCache | undefined,
) {
  const page = await renderedVisit(env, live, visit, cache);

  if (page.status === 'missing') {
    return releaseNotFound(request, env, live, url);
  }

  if (page.status === 'failed') {
    return releaseError(request, env, live);
  }

  const etag = `"${live.releaseId}-${page.hash}"`;
  const headers = {
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Security-Policy': contentPolicy(page.styleHash),
    'Cache-Control': 'public, max-age=0, must-revalidate',
    ETag: etag,
  };

  return request.headers.get('If-None-Match') === etag
    ? respond(request, 304, null, headers)
    : respond(request, 200, withShareImageAt(page.body, url.origin), headers);
}
