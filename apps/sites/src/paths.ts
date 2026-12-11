import { parseSiteLabel } from '@texivora/kernel';

/**
 * The site a request host names, as in `<slug>.texivora.app`, and the release
 * number for a version address such as `<slug>-v3.texivora.app`. Only one
 * label may precede the sites domain, so nested subdomains never match.
 */
export function siteFromHost(hostname: string, domain: string) {
  const host = hostname.toLowerCase();
  const suffix = `.${domain.toLowerCase()}`;

  if (!host.endsWith(suffix)) {
    return undefined;
  }

  return parseSiteLabel(host.slice(0, -suffix.length));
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
