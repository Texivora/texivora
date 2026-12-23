import {
  type PageVisit,
  pageVisit,
  releaseSourceKey,
  requestPages,
  requestPagesFile,
} from '@texivora/kernel';
import type { ServedRelease, SitesEnv } from './serve';

/** Where rendered visits are kept, such as Cloudflare's cache. */
export type VisitCache = {
  match(key: string): Promise<Response | undefined>;
  put(key: string, response: Response): Promise<void>;
  /** Keeps work running after the response is sent. */
  waitUntil(promise: Promise<unknown>): void;
};

/**
 * How long a rendered visit is reused. New data makes a new address at once;
 * this bounds how far a page that reads the time falls behind.
 */
const visitSeconds = 60;

/**
 * What a visit to a release file asks for beyond the file itself, with the
 * name of the data it is rendered from. Undefined when the file is enough.
 */
export async function findVisit(
  env: SitesEnv,
  live: ServedRelease,
  file: string,
  search: URLSearchParams,
) {
  // Only live data can differ between visits.
  if (!live.liveData || !file.endsWith('index.html')) {
    return undefined;
  }

  const list = await env.SITES.get(
    releaseSourceKey(live.projectId, live.releaseId, requestPagesFile),
  );
  const parsed = list && requestPages.safeParse(await list.json());
  const visit = parsed?.data && pageVisit(parsed.data, file, search);

  return visit && { visit, data: parsed.data.data };
}

/** An address for a rendered visit that no visitor can ask for. */
function cacheKey(live: ServedRelease, data: string, visit: PageVisit) {
  const key = new URL(
    [live.releaseId, data, visit.pageId, visit.item ?? '']
      .map(encodeURIComponent)
      .join('/'),
    'https://visits.invalid/',
  );

  for (const [name, value] of visit.search) {
    key.searchParams.set(name, value);
  }

  return key.toString();
}

async function hash(text: string) {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(text),
  );

  return btoa(String.fromCharCode(...new Uint8Array(digest)));
}

/**
 * One page rendered for a visit: its markup, a hash of it, and the hash of
 * the styles inside it for the content security policy.
 */
export async function renderedVisit(
  env: SitesEnv,
  live: ServedRelease,
  { visit, data }: { visit: PageVisit; data: string },
  cache: VisitCache | undefined,
) {
  const key = cacheKey(live, data, visit);
  const kept = await cache?.match(key);

  if (kept) {
    return {
      status: 'ready' as const,
      body: await kept.text(),
      hash: kept.headers.get('X-Page-Hash') ?? '',
      styleHash: kept.headers.get('X-Style-Hash') ?? '',
    };
  }

  // Loaded only when it is needed, so serving files stays quick to start.
  const { renderVisit } = await import('@texivora/backend/sites');
  const page = await renderVisit(env, live, visit);

  if (page.status !== 'ready') {
    return page;
  }

  const [bodyHash, styleHash] = await Promise.all([
    hash(page.body),
    hash(page.style),
  ]);

  cache?.waitUntil(
    cache.put(
      key,
      new Response(page.body, {
        headers: {
          'Cache-Control': `public, max-age=${visitSeconds}`,
          'X-Page-Hash': bodyHash,
          'X-Style-Hash': styleHash,
        },
      }),
    ),
  );

  return {
    status: 'ready' as const,
    body: page.body,
    hash: bodyHash,
    styleHash,
  };
}
