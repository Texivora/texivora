import { createFileRoute } from '@tanstack/react-router';
import { renderPage } from '../-page-config';
import { loadStudioData } from '../-utils/queries';

const renderProjects = renderPage.forResource('projects');

export const Route = createFileRoute('/_studio/projects/')({
  loader: ({ context }) => loadStudioData(context.queryClient),
  ...renderProjects({ component: '*' }),
});
