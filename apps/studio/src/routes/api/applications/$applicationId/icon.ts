import { createFileRoute } from '@tanstack/react-router';
import { getBackend } from '../../../../server/backend';

export const Route = createFileRoute('/api/applications/$applicationId/icon')({
  server: {
    handlers: {
      GET: handleIcon,
      POST: handleIcon,
      PUT: handleIcon,
      DELETE: handleIcon,
    },
  },
});

function handleIcon({
  request,
  params,
}: {
  request: Request;
  params: { applicationId: string };
}) {
  return getBackend().handleApplicationIcon(request, params.applicationId);
}
