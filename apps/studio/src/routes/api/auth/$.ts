import { createFileRoute } from '@tanstack/react-router';

import { createContext } from '../../../server/context';

export const Route = createFileRoute('/api/auth/$')({
  server: { handlers: { GET: handleAuth, POST: handleAuth } },
});

async function handleAuth({ request }: { request: Request }) {
  const context = createContext();

  try {
    return await context.auth.handler(request);
  } finally {
    await context.close();
  }
}
