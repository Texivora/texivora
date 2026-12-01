import { createFileRoute, redirect } from '@tanstack/react-router';

export const Route = createFileRoute('/studio/settings/')({
  beforeLoad: () => {
    throw redirect({ to: '/studio/settings/workspaces' });
  },
});
