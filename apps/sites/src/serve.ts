import { releaseKey } from '@texivora/kernel';
import { releasePath, siteSlugFromHost } from './paths';

export type SitesEnv = {
  DB: D1Database;
  SITES: R2Bucket;
  SITES_DOMAIN: string;
};

type LiveRelease = { projectId: string; releaseId: string };

// Published pages contain no scripts, forms or frames, so the policy allows
// only their own stylesheets and images.
const securityHeaders = {
  'Content-Security-Policy':
    "default-src 'none'; style-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
};
const platformNotFound =
  '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Site not found</title></head><body><h1>Site not found</h1><p>No published site lives at this address.</p></body></html>';

// A site is live only while its project can have pages, its workspace exists
// and its live release belongs to it.
function findLiveRelease(db: D1Database, slug: string) {
  return db
    .prepare(
      `SELECT applications.id AS projectId, project_releases.id AS releaseId
       FROM applications
       JOIN workspaces ON workspaces.id = applications.workspace_id
       JOIN project_releases
         ON project_releases.id = applications.live_release_id
        AND project_releases.application_id = applications.id
       WHERE applications.site_slug = ?
         AND workspaces.deleted_at IS NULL
         AND applications.project_type IN ('application', 'static-site')`,
    )
    .bind(slug)
    .first<LiveRelease>();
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

async function releaseNotFound(
  request: Request,
  env: SitesEnv,
  live: LiveRelease,
) {
  const page = await env.SITES.get(
    releaseKey(live.projectId, live.releaseId, '404.html'),
  );

  if (!page) {
    return notFound(request);
  }

  return respond(request, 404, page.body, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
  });
}

/**
 * Serves one request for a published site. Only the live release of the
 * site the host names is readable, and responses never set cookies.
 */
export async function serveSite(request: Request, env: SitesEnv) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return respond(request, 405, null, { Allow: 'GET, HEAD' });
  }

  const url = new URL(request.url);
  const slug = siteSlugFromHost(url.hostname, env.SITES_DOMAIN);

  if (!slug) {
    return notFound(request);
  }

  const live = await findLiveRelease(env.DB, slug);

  if (!live) {
    return notFound(request);
  }

  const path = releasePath(url.pathname);

  if (!path) {
    return releaseNotFound(request, env, live);
  }

  const file = await env.SITES.get(
    releaseKey(live.projectId, live.releaseId, path),
  );

  if (!file) {
    return releaseNotFound(request, env, live);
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

  return respond(request, 200, file.body, headers);
}
