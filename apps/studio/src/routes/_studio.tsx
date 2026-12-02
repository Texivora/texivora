import { createFileRoute, Outlet, redirect } from '@tanstack/react-router';
import { getSession } from '../server/functions';
import { StudioShell } from './_studio/-layout';

export const Route = createFileRoute('/_studio')({
  head: () => ({ meta: [{ title: 'Texivora Studio' }] }),
  beforeLoad: async ({ context }) => {
    const user = await context.queryClient.query({
      queryKey: ['session'],
      queryFn: () => getSession(),
      staleTime: 30_000,
    });

    if (!user) {
      context.queryClient.removeQueries({ queryKey: ['session'] });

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
