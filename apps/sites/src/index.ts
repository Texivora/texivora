import { type SitesEnv, serveSite } from './serve';

export default {
  fetch: (request, env) => serveSite(request, env),
} satisfies ExportedHandler<SitesEnv>;
