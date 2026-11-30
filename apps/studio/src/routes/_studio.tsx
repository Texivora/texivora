import { createFileRoute, Outlet, redirect } from '@tanstack/react-router';

import { getSession } from '../server/functions';

import { StudioShell } from './_studio/-layout';

export const Route = createFileRoute('/_studio')({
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
