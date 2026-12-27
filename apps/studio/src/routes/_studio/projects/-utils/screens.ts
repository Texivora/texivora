/**
 * What a project's path shows: an app's pages on the canvas, another screen of
 * an app such as its releases, or the screen the path names, such as `theme`.
 */
export function projectScreen(pathname: string) {
  const [name, , inApp] = pathname.split('/').filter(Boolean).slice(2);

  if (name !== 'apps') {
    return name;
  }

  return inApp === undefined || inApp === 'pages' ? 'canvas' : 'app';
}
