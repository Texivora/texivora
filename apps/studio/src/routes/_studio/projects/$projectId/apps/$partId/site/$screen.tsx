import { createFileRoute, redirect } from '@tanstack/react-router';
import { contributionsTo } from '@texivora/plugin-sdk';
import { workspace } from '@texivora/workspace-plugin';
import {
  actionNameOf,
  includedFeatures,
  loadViews,
} from '../../../../../../../lib/plugins';
import { loadStudioData } from '../../../../../-utils/queries';
import { renderProjectPane } from '../../../-layout';

const renderSiteScreen = renderProjectPane.forResource('siteScreens');

/** A screen of a site that a plugin adds, for people who can use it. */
export const Route = createFileRoute(
  '/_studio/projects/$projectId/apps/$partId/site/$screen',
)({
  loader: async ({ context: { queryClient }, params }) => {
    const { projectId, screen } = params;
    const { applications } = await loadStudioData(queryClient);
    const project = applications.find(({ id }) => id === projectId);
    const shown = includedFeatures.find(({ plugin }) =>
      contributionsTo(plugin, workspace, 'siteScreens').some(
        ({ key, needs }) =>
          key === screen &&
          (!needs || project?.actions.includes(actionNameOf(plugin, needs))),
      ),
    );

    if (project && !shown) {
      throw redirect({
        to: '/projects/$projectId',
        params: { projectId },
        replace: true,
      });
    }

    if (shown) {
      await loadViews(shown.plugin);
    }
  },
  ...renderSiteScreen({ component: '*' }),
});
