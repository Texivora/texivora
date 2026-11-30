import { createFileRoute, Outlet, redirect } from '@tanstack/react-router';

import { getSession } from '../server/functions';

import { StudioShell } from './studio/-layout';

export const Route = createFileRoute('/studio')({
  validateSearch: (search: Record<string, unknown>): { workspace?: string | undefined } => ({
    workspace: typeof search.workspace === 'string' && search.workspace.length > 0 ? search.workspace : undefined,
  }),
  head: () => ({ meta: [{ title: 'Texivora Studio' }] }),
  beforeLoad: async () => {
    const user = await getSession();

    if (!user) {
      throw redirect({ to: '/login' });
    }

    return { user };
  },
  component: Studio,
});

function Studio() {
  return (
    <StudioShell>
      <Outlet />
    </StudioShell>
  );
}
