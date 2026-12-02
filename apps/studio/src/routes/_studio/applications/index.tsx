import { createFileRoute } from '@tanstack/react-router';
import { renderPage } from '../-page-config';
import { loadStudioData } from '../-utils/queries';

export const renderApplicationsComponents =
  renderPage.forResource('applications');
export const Route = createFileRoute('/_studio/applications/')({
  staleTime: 0,
  gcTime: 0,
  loader: ({ context }) => loadStudioData(context.queryClient, context.user.id),
  ...renderApplicationsComponents({ component: '*' }),
});
