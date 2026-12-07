import { createFileRoute, redirect } from '@tanstack/react-router';

export const Route = createFileRoute('/_studio/applications/')({
  beforeLoad: () => {
    throw redirect({ to: '/projects', replace: true });
  },
});
