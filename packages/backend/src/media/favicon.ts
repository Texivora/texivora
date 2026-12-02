import { imageContentType, readLimited } from './image-validation';

const maximumPageBytes = 256 * 1024;
const maximumIconBytes = 256 * 1024;
const maximumRedirects = 3;
const maximumCandidates = 4;
const requestTimeoutMs = 4000;

// The address comes from a user, so only public web hosts may be requested.
export function isPublicUrl(url: URL) {
  const host = url.hostname.toLowerCase().replace(/\.$/, '');

  return (
    ['http:', 'https:'].includes(url.protocol) &&
    url.port === '' &&
    !url.username &&
    !url.password &&
    host.includes('.') &&
    // URL parsing normalizes every IPv4 spelling to dotted decimal.
    !/^[\d.]+$/.test(host) &&
    !host.startsWith('[') &&
    !/(^|\.)(localhost|local|internal|lan|home|corp|arpa|onion)$/.test(host)
  );
}

async function request(url: URL, limit: number, fetcher: typeof fetch) {
  let current = url;

  for (let hop = 0; hop <= maximumRedirects; hop += 1) {
    if (!isPublicUrl(current)) {
      return null;
    }

    const response = await fetcher(current.href, {
      redirect: 'manual',
      signal: AbortSignal.timeout(requestTimeoutMs),
      headers: {
        'user-agent': 'Mozilla/5.0 (compatible; FaviconFetcher/1.0)',
      },
    });
    const location = response.headers.get('location');

    if (response.status >= 300 && response.status < 400 && location) {
      await response.body?.cancel();

      if (!URL.canParse(location, current.href)) {
        return null;
      }

      current = new URL(location, current);
      continue;
    }

    if (!response.ok) {
      await response.body?.cancel();

      return null;
    }

    return { url: current, body: await readLimited(response.body, limit) };
  }

  return null;
}

async function attempt<T>(action: () => Promise<T>) {
  try {
    return await action();
  } catch {
    return null;
  }
}

function readAttribute(tag: string, name: string) {
  const match = new RegExp(
    `\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`,
    'i',
  ).exec(tag);

  return (match?.[1] ?? match?.[2] ?? match?.[3] ?? '').replaceAll(
    '&amp;',
    '&',
  );
}

export function findIconLinks(html: string, base: URL) {
  const icons: URL[] = [];
  const touchIcons: URL[] = [];

  for (const [tag] of html.matchAll(/<link\s[^>]{1,2000}>/gi)) {
    const rel = readAttribute(tag, 'rel').toLowerCase().split(/\s+/);
    const href = readAttribute(tag, 'href');

    if (!href || !URL.canParse(href, base.href)) {
      continue;
    }

    if (rel.includes('icon')) {
      icons.push(new URL(href, base));
    } else if (rel.includes('apple-touch-icon')) {
      touchIcons.push(new URL(href, base));
    }
  }

  return [...icons, ...touchIcons];
}

export async function fetchFavicon(
  externalUrl: string,
  fetcher: typeof fetch = fetch,
) {
  if (!URL.canParse(externalUrl)) {
    return null;
  }

  const start = new URL(externalUrl);
  const page = await attempt(() => request(start, maximumPageBytes, fetcher));
  const base = page?.url ?? start;
  const links = page
    ? findIconLinks(new TextDecoder().decode(page.body.bytes), base)
    : [];
  const candidates = [
    ...links.slice(0, maximumCandidates - 1),
    new URL('/favicon.ico', base),
  ];

  for (const candidate of candidates) {
    const icon = await attempt(() =>
      request(candidate, maximumIconBytes, fetcher),
    );

    if (!icon || icon.body.isTruncated) {
      continue;
    }

    const contentType = imageContentType(icon.body.bytes, 'favicon');

    if (contentType) {
      return { bytes: icon.body.bytes, contentType };
    }
  }

  return null;
}
