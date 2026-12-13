import { createFileRoute } from '@tanstack/react-router';
import { notesSince, releaseVersion } from '../../lib/release-notes';
import { studioVersion } from '../../lib/version';

export const Route = createFileRoute('/api/version')({
  server: {
    handlers: {
      // Public product information, so no session is needed.
      GET: ({ request }) => {
        const since = releaseVersion.safeParse(
          new URL(request.url).searchParams.get('since'),
        );

        return Response.json(
          {
            version: studioVersion,
            ...(since.success && notesSince(since.data)),
          },
          { headers: { 'cache-control': 'no-store' } },
        );
      },
    },
  },
});
