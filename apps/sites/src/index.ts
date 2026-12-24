import { type SitesEnv, serveSite } from './serve';

// The browser's types, which are also loaded, leave out Cloudflare's own cache.
const { default: cache } = caches as CacheStorage & { default: Cache };

export default {
  fetch: (request, env, context) =>
    serveSite(request, env, {
      match: (key) => cache.match(key),
      put: (key, response) => cache.put(key, response),
      waitUntil: (promise) => context.waitUntil(promise),
    }),
} satisfies ExportedHandler<SitesEnv>;
