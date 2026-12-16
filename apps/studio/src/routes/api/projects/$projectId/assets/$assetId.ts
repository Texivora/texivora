import { createFileRoute } from '@tanstack/react-router';
import { getBackend } from '../../../../../server/backend';

export const Route = createFileRoute(
  '/api/projects/$projectId/assets/$assetId',
)({
  server: {
    handlers: {
      GET: ({ request, params }) =>
        getBackend().handleAssetRead(request, params.projectId, params.assetId),
    },
  },
});
