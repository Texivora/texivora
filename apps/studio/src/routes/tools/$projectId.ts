import { createFileRoute } from '@tanstack/react-router';
import { getBackend } from '../../server/backend';

/** Where a connected agent calls the tools of one project. */
export const Route = createFileRoute('/tools/$projectId')({
  server: {
    handlers: {
      ANY: ({ request, params }) =>
        getBackend().handleAgent(request, params.projectId),
    },
  },
});
