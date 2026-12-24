import { createFileRoute } from '@tanstack/react-router';
import { getBackend } from '../../../server/backend';

/** Tells an agent which server signs it in. Agents look for it at the root. */
export const Route = createFileRoute('/.well-known/oauth-protected-resource/$')(
  {
    server: {
      handlers: { ANY: ({ request }) => getBackend().handleAuth(request) },
    },
  },
);
