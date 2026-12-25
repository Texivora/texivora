import { createFileRoute } from '@tanstack/react-router';
import { getBackend } from '../server/backend';

/** Where a connected agent calls Texivora's tools. */
export const Route = createFileRoute('/mcp')({
  server: {
    handlers: { ANY: ({ request }) => getBackend().handleAgent(request) },
  },
});
