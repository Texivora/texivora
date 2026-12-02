import { createFileRoute } from '@tanstack/react-router';
import { getBackend } from '../../server/backend';

export const Route = createFileRoute('/api/feedback-webhook')({
  server: {
    handlers: {
      POST: ({ request }) => getBackend().handleFeedbackWebhook(request),
    },
  },
});
