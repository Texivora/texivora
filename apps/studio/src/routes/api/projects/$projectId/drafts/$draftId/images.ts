import { createFileRoute } from '@tanstack/react-router';
import { getBackend } from '../../../../../../server/backend';

export const Route = createFileRoute(
  '/api/projects/$projectId/drafts/$draftId/images',
)({
  server: {
    handlers: {
      POST: ({ request, params }) =>
        getBackend().handleDraftImage(
          request,
          params.projectId,
          params.draftId,
        ),
    },
  },
});
