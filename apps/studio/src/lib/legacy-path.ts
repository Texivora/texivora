// Each segment is encoded so the result can never become another origin.
export function legacyStudioPath(splat = '') {
  const segments = splat.split('/').filter((segment) => segment !== '');

  return `/${segments.map((segment) => encodeURIComponent(segment)).join('/')}`;
}
