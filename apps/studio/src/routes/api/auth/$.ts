import { createFileRoute } from '@tanstack/react-router';
import { withHttpContext } from '../../../server/request';

export const Route = createFileRoute('/api/auth/$')({
  server: { handlers: { GET: handleAuth, POST: handleAuth } },
});

async function handleAuth({ request }: { request: Request }) {
  return withHttpContext('auth.request', (context) =>
    context.auth.handler(request),
  );
}
