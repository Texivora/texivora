import { createFileRoute } from '@tanstack/react-router';
import { getBackend } from '../../../../server/backend';

export const Route = createFileRoute('/api/feedback-files/$id/$name')({
  server: {
    handlers: {
      GET: ({ request, params }) =>
        getBackend().handleFeedbackFile(request, params.id, params.name),
    },
  },
});
