import { createFileRoute, redirect } from '@tanstack/react-router';
import { allowsActions } from '@texivora/kernel';
import { loadStudioData } from '../../../../-utils/queries';
import { pagesQueryOptions } from '../../../-utils/pages';
import { redirectsQueryOptions } from '../../../-utils/redirects';
import { renderProjectPane } from '../../-layout';

const renderRedirects = renderProjectPane.forResource('redirects');

/** Where a site sends its old addresses, for people who can design it. */
export const Route = createFileRoute(
  '/_studio/projects/$projectId/apps/$partId/redirects',
)({
  loader: async ({ context: { queryClient }, params }) => {
    const { projectId, partId } = params;
    const { applications } = await loadStudioData(queryClient);
    const project = applications.find(({ id }) => id === projectId);

    if (project && !allowsActions(project.actions, 'workspace.editRedirects')) {
      throw redirect({
        to: '/projects/$projectId',
        params: { projectId },
        replace: true,
      });
    }

    await Promise.all([
      queryClient.ensureQueryData(redirectsQueryOptions(projectId, partId)),
      queryClient.ensureQueryData(pagesQueryOptions(projectId, partId)),
    ]);
  },
  ...renderRedirects({ component: '*' }),
});
