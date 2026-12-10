/** The pages of a release, home page first, by the path that serves them. */
export function releasePages(files: { path: string }[]) {
  return files
    .map((file) => file.path)
    .filter((path) => path.endsWith('.html'))
    .sort((a, b) => {
      if (a === 'index.html' || b === '404.html') {
        return -1;
      }

      if (b === 'index.html' || a === '404.html') {
        return 1;
      }

      return a.localeCompare(b);
    });
}

/**
 * One page of a release as a self-contained document for a sandboxed frame:
 * its stylesheet is inlined, because the frame has no address to load files
 * from, and links do nothing, because the preview is read-only.
 */
export function releasePreview(
  files: { path: string; body: string }[],
  path: string,
) {
  const page = files.find((file) => file.path === path);

  if (!page) {
    return undefined;
  }

  const styles = new Map(files.map((file) => [`/${file.path}`, file.body]));

  return page.body
    .replace(
      /<link rel="stylesheet" href="([^"]+)">/g,
      (_, href: string) =>
        `<style>${(styles.get(href) ?? '').replaceAll('</', '<\\/')}</style>`,
    )
    .replace('</head>', '<style>a{pointer-events:none}</style></head>');
}
