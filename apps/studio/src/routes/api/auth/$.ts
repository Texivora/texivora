import { createFileRoute } from '@tanstack/react-router';
import { prepareAuthRequest } from '../../../server/auth-transport';
import { withHttpContext } from '../../../server/request';

export const Route = createFileRoute('/api/auth/$')({
  server: { handlers: { GET: handleAuth, POST: handleAuth } },
});

async function handleAuth({ request }: { request: Request }) {
  return withHttpContext('auth.request', async (context) => {
    const prepared = prepareAuthRequest(request, context.authConfig);

    if (!prepared) {
      return Response.json(
        { message: 'Authentication is temporarily unavailable.' },
        { status: 503, headers: { 'cache-control': 'private, no-store' } },
      );
    }

    const response = await context.auth.handler(prepared);
    const headers = new Headers(response.headers);
    headers.set('cache-control', 'private, no-store');

    if (response.status === 429) {
      const retryAfter = headers.get('x-retry-after');

      if (retryAfter && /^\d+$/.test(retryAfter)) {
        headers.set('retry-after', retryAfter);
      }
    }

    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  });
}
