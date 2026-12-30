import { pageRole, rolePages } from '@texivora/kernel';
import { schemeScript } from '@texivora/page-renderer';

/** Home, then the site's pages, then its Not found and Error pages. */
function pageOrder(path: string) {
  return path === 'index.html'
    ? 0
    : 2 + pageRole.options.findIndex((role) => rolePages[role].file === path);
}

/** The pages of a release, home page first, by the path that serves them. */
export function releasePages(files: { path: string }[]) {
  return files
    .map((file) => file.path)
    .filter((path) => path.endsWith('.html'))
    .sort((a, b) => pageOrder(a) - pageOrder(b) || a.localeCompare(b));
}

/**
 * One page of a release as a self-contained document for a sandboxed frame.
 * Its stylesheet is inlined, because the frame has no address to load files
 * from, and its images and fonts load through `fileSrc`. Studio follows its
 * links itself, through `releaseLink`.
 */
export function releasePreview(
  files: { path: string; body: string }[],
  path: string,
  fileSrc?: (file: string) => string,
) {
  const page = files.find((file) => file.path === path);

  if (!page) {
    return undefined;
  }

  const styles = new Map(files.map((file) => [`/${file.path}`, file.body]));

  return (
    page.body
      // The frame runs no scripts. Studio does what this one does.
      .replace(`<script>${schemeScript}</script>`, '')
      .replace(
        /<link rel="stylesheet" href="([^"]+)">/g,
        (_, href: string) =>
          `<style>${(styles.get(href) ?? '').replaceAll('</', '<\\/')}</style>`,
      )
      .replace(
        /src="\/_site\/images\/([0-9a-f-]{36}\.[a-z]+)"/g,
        (match, file: string) => (fileSrc ? `src="${fileSrc(file)}"` : match),
      )
      .replace(
        /url\("\/_site\/fonts\/([a-z\d-]+\.[a-f\d]{64}\.woff2)"\)/g,
        (match, file: string) => (fileSrc ? `url("${fileSrc(file)}")` : match),
      )
  );
}

/** Where a link in a release preview leads. */
export type ReleaseLink =
  | { type: 'page'; path: string }
  | { type: 'section'; id: string }
  | { type: 'external'; href: string };

/**
 * What following a link in a release preview does: a path opens that page of
 * the release, or its not-found page; `#name` scrolls to a section; any other
 * address opens outside Studio. Unsafe addresses lead nowhere.
 */
export function releaseLink(
  href: string,
  pages: string[],
): ReleaseLink | undefined {
  if (href.startsWith('#')) {
    return href.length > 1
      ? { type: 'section', id: decodeURIComponent(href.slice(1)) }
      : undefined;
  }

  if (href.startsWith('/') && !href.startsWith('//')) {
    const pathname = href.replace(/[?#].*$/, '').replace(/^\/+|\/+$/g, '');
    const path = pathname ? `${pathname}/index.html` : 'index.html';

    if (pages.includes(path)) {
      return { type: 'page', path };
    }

    return pages.includes('404.html')
      ? { type: 'page', path: '404.html' }
      : undefined;
  }

  return /^(https?:|mailto:|tel:)/i.test(href)
    ? { type: 'external', href }
    : undefined;
}
