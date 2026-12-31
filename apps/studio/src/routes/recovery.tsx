import { createFileRoute } from '@tanstack/react-router';
import { z } from 'zod';
import { Recovery } from './-components/recovery';

const recoverySearch = z.object({
  /** What someone looks for in the list of all plugins, once it is open. */
  plugins: z.string().optional().catch(undefined),
});

/** Outside Studio's own routes, so it opens when those don't. */
export const Route = createFileRoute('/recovery')({
  validateSearch: recoverySearch,
  head: () => ({ meta: [{ title: 'Recover Studio' }] }),
  component: Recovery,
});
