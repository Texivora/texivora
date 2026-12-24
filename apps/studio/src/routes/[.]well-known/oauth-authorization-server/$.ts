import { createFileRoute } from '@tanstack/react-router';
import { getBackend } from '../../../server/backend';

/** Tells an agent how to sign in. Agents look for it at the root. */
export const Route = createFileRoute(
  '/.well-known/oauth-authorization-server/$',
)({
  server: {
    handlers: { ANY: ({ request }) => getBackend().handleAuth(request) },
  },
});
