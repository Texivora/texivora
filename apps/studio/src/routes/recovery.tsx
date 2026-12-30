import { createFileRoute } from '@tanstack/react-router';
import { Recovery } from './-components/recovery';

/** Outside Studio's own routes, so it opens when those don't. */
export const Route = createFileRoute('/recovery')({
  head: () => ({ meta: [{ title: 'Recover Studio' }] }),
  component: Recovery,
});
