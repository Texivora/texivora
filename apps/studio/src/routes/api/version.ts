import { createFileRoute } from '@tanstack/react-router';
import { studioVersion } from '../../lib/version';

export const Route = createFileRoute('/api/version')({
  server: {
    handlers: {
      GET: () =>
        Response.json(
          { version: studioVersion },
          { headers: { 'cache-control': 'no-store' } },
        ),
    },
  },
});
