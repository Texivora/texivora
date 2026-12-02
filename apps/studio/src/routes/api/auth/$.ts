import { createFileRoute } from '@tanstack/react-router';
import { getBackend } from '../../../server/backend';

export const Route = createFileRoute('/api/auth/$')({
  server: { handlers: { GET: handleAuth, POST: handleAuth } },
});

function handleAuth({ request }: { request: Request }) {
  return getBackend().handleAuth(request);
}
