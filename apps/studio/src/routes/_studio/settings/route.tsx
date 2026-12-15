import { createFileRoute } from '@tanstack/react-router';
import { settingsSearchSchema } from '../-settings/location';
import { settingsRedirect } from '../-settings/mask';
import { loadStudioData } from '../-utils/queries';

export const Route = createFileRoute('/_studio/settings')({
  // Resolve the masked destination in browser history, not an HTTP redirect loop.
  ssr: false,
  validateSearch: settingsSearchSchema,
  beforeLoad: async ({ context, location }) => {
    await loadStudioData(context.queryClient);

    throw settingsRedirect(location.pathname, location.search);
  },
});
