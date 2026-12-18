import { useQuery } from '@tanstack/react-query';
import { createFileRoute, redirect } from '@tanstack/react-router';
import { roleAllows } from '@texivora/kernel';
import {
  applicationQueryOptions,
  loadStudioData,
} from '../../../../-utils/queries';
import { PausedPages } from '../../../-components/paused-pages';
import { pagesQueryOptions } from '../../../-utils/pages';
import { isOpenApp } from '../../../-utils/parts';

/** Opens an app at its first page, the page it was created with. */
export const Route = createFileRoute(
  '/_studio/projects/$projectId/apps/$partId/',
)({
  loader: async ({ context, params }) => {
    const data = await loadStudioData(context.queryClient);
    const project = data.applications.find(
      (item) => item.id === params.projectId,
    );

    // Only owners and designers list and edit an app's pages.
    if (
      !project ||
      !roleAllows(project.role, 'design') ||
      !isOpenApp(project.parts, params.partId)
    ) {
      return;
    }

    const pages = await context.queryClient
      .ensureQueryData(pagesQueryOptions(params.projectId, params.partId))
      .catch(() => []);
    const first = pages.at(0);

    if (first) {
      throw redirect({
        to: '/projects/$projectId/apps/$partId/pages/$pageId',
        params: { ...params, pageId: first.id },
        search: true,
        replace: true,
      });
    }
  },
  component: App,
});

function App() {
  const { projectId } = Route.useParams();
  const projects = useQuery(applicationQueryOptions());
  const project = projects.data?.find((item) => item.id === projectId);

  if (!project) {
    return null;
  }

  if (!roleAllows(project.role, 'design')) {
    return (
      <div className='space-y-3 p-8'>
        <h2 className='text-lg font-semibold'>Editing is for designers</h2>
        <p className='text-sm text-muted-foreground'>
          This project is shared with you. Its owners and designers open its
          apps.
        </p>
      </div>
    );
  }

  return <PausedPages project={project} />;
}
