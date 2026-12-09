import { siteSlug } from '@texivora/kernel';

/**
 * The site slug a request host names, as in `<slug>.texivora.app`. Only one
 * label may precede the sites domain, so nested subdomains never match.
 */
export function siteSlugFromHost(hostname: string, domain: string) {
  const host = hostname.toLowerCase();
  const suffix = `.${domain.toLowerCase()}`;

  if (!host.endsWith(suffix)) {
    return undefined;
  }

  const label = host.slice(0, -suffix.length);
  const parsed = siteSlug.safeParse(label);

  return parsed.success ? parsed.data : undefined;
}

/**
 * The release file a URL path names. A path without a file extension is a
 * page directory and serves its `index.html`. Paths with unsafe or
 * undecodable segments name nothing.
 */
export function releasePath(pathname: string) {
  const segments: string[] = [];

  for (const raw of pathname.split('/').slice(1)) {
    let segment: string;

    try {
      segment = decodeURIComponent(raw);
    } catch {
      return undefined;
    }

    if (
      segment === '.' ||
      segment === '..' ||
      /[/\\]/.test(segment) ||
      /[\u0000-\u001f\u007f]/.test(segment)
    ) {
      return undefined;
    }

    segments.push(segment);
  }

  const last = segments.at(-1) ?? '';
  const directory = segments.filter(Boolean);

  if (last.includes('.')) {
    return directory.join('/');
  }

  return [...directory, 'index.html'].join('/');
}
