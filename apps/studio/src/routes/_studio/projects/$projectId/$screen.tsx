import { createFileRoute, redirect } from '@tanstack/react-router';
import { allowsActions } from '@texivora/kernel';
import { contributionsTo, type FeaturePlugin } from '@texivora/plugin-sdk';
import { tabs } from '@texivora/tabs-plugin';
import {
  canUseContribution,
  includedFeatures,
  loadViews,
} from '../../../../lib/plugins';
import { studioScreenSearch, studioScreens } from '../../../../plugins/screens';
import { loadStudioData } from '../../-utils/queries';
import { renderProjectPane } from './-layout';

const renderScreen = renderProjectPane.forResource('screens');

/** A screen of a project that a plugin draws, for people who can use it. */
export const Route = createFileRoute('/_studio/projects/$projectId/$screen')({
  validateSearch: studioScreenSearch,
  loader: async ({ context: { queryClient }, params }) => {
    const { projectId, screen } = params;
    const { applications } = await loadStudioData(queryClient);
    const project = applications.find(({ id }) => id === projectId);
    const has = ({ plugin }: { plugin: FeaturePlugin }) =>
      contributionsTo(plugin, tabs, 'screens').some(
        ({ key, value, needs }) =>
          key === screen &&
          value.view &&
          canUseContribution(project?.actions ?? [], { plugin, needs }),
      );
    const own = studioScreens.find(
      ({ plugin, needs = [] }) =>
        has({ plugin }) && allowsActions(project?.actions ?? [], needs),
    );
    const included = includedFeatures.find(has);

    if (project && !own && !included) {
      throw redirect({
        to: '/projects/$projectId',
        params: { projectId },
        replace: true,
      });
    }

    if (own) {
      await own.load({ queryClient, projectId });
    } else if (included) {
      await loadViews(included.plugin);
    }
  },
  ...renderScreen({ component: '*' }),
});
