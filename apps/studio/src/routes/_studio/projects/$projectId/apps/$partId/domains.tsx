import { createFileRoute, redirect } from '@tanstack/react-router';
import { allowsActions } from '@texivora/kernel';
import { loadStudioData } from '../../../../-utils/queries';
import { domainsQueryOptions } from '../../../-utils/domains';
import { releasesQueryOptions } from '../../../-utils/releases';
import { renderProjectPane } from '../../-layout';

const renderDomains = renderProjectPane.forResource('domains');

/** The site's own domains, for people who manage the project. */
export const Route = createFileRoute(
  '/_studio/projects/$projectId/apps/$partId/domains',
)({
  loader: async ({ context: { queryClient }, params }) => {
    const { projectId, partId } = params;
    const { applications } = await loadStudioData(queryClient);
    const project = applications.find(({ id }) => id === projectId);
    const releases = {
      to: '/projects/$projectId/apps/$partId/releases',
      params,
      replace: true,
    } as const;

    if (
      project &&
      !allowsActions(project.actions, 'workspace.setSiteAddress')
    ) {
      throw redirect(releases);
    }

    const [{ available }] = await Promise.all([
      queryClient.ensureQueryData(domainsQueryOptions(projectId, partId)),
      queryClient.ensureQueryData(releasesQueryOptions(projectId, partId)),
    ]);

    // This Studio can't connect domains; the server logs why.
    if (!available) {
      throw redirect(releases);
    }
  },
  ...renderDomains({ component: '*' }),
});
