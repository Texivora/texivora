import { createFileRoute } from '@tanstack/react-router';
import { getBackend } from '../../../../server/backend';

export const Route = createFileRoute('/api/workspaces/$workspaceId/image')({
  server: {
    handlers: { GET: handleImage, PUT: handleImage, DELETE: handleImage },
  },
});

function handleImage({
  request,
  params,
}: {
  request: Request;
  params: { workspaceId: string };
}) {
  return getBackend().handleWorkspaceImage(request, params.workspaceId);
}
