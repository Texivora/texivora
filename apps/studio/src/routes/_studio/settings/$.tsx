import { createFileRoute } from '@tanstack/react-router';
import { settingsSearchSchema } from '../-settings/location';
import { settingsRedirect } from '../-settings/mask';
import { loadStudioData } from '../-utils/queries';

// Settings URLs open the overlay over the Studio start page, with the
// address bar masked back to this URL (see `../-settings/mask.ts`). Settings
// appended to other pages' URLs are rewritten to this route by the router.
export const Route = createFileRoute('/_studio/settings/$')({
  // Resolve the masked destination in browser history, not an HTTP redirect loop.
  ssr: false,
  validateSearch: settingsSearchSchema,
  beforeLoad: async ({ context, location }) => {
    await loadStudioData(context.queryClient);

    throw settingsRedirect(location.pathname, location.search);
  },
});
