import { createFileRoute } from '@tanstack/react-router';
import { settingsSearchSchema } from '../-settings/location';

// The address bar's settings URLs. Opening one redirects to the page below
// with the `settings` search param (see `../-settings/mask.ts`), so this
// route never renders; it gives settings links a typed destination.
export const Route = createFileRoute('/_studio/settings/$')({
  validateSearch: settingsSearchSchema,
});
