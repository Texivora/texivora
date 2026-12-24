/**
 * What agents need to sign in. Better Auth's OAuth provider has many more
 * routes: some let any signed-in person register an agent of their own, which
 * would get around the approved ones. So the rest are closed, including any a
 * later version adds.
 */
const openAgentPaths = new Set([
  '/oauth2/authorize',
  '/oauth2/consent',
  '/oauth2/token',
  '/oauth2/revoke',
]);

/** Whether Studio answers this Better Auth route with 404. */
export function isClosedPath(path: string) {
  // Better Auth's own reset link puts the token in a query string. Studio's
  // links go straight to its page instead.
  if (path === '/reset-password/:token') {
    return true;
  }

  // Turns a Studio session into a signed token, which nothing here uses.
  if (path === '/token') {
    return true;
  }

  return /^\/(admin\/)?oauth2\//.test(path) && !openAgentPaths.has(path);
}
