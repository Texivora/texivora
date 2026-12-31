import { createFileRoute, redirect } from '@tanstack/react-router';
import { allowsActions, contentEditors } from '@texivora/kernel';
import { loadStudioScreen } from '../../../../../plugins/screens';
import { loadStudioData } from '../../../-utils/queries';
import { renderProjectPane } from '../-layout';

const renderScreen = renderProjectPane.forResource('screens');

/**
 * The Content screen, which a plugin draws. It has a route of its own because
 * it has more addresses: `content/$partId/$pageId` is about that page, and
 * `content` itself about the first.
 */
export const Route = createFileRoute('/_studio/projects/$projectId/content')({
  staticData: { screen: 'content' },
  loader: async ({ context: { queryClient }, params: { projectId } }) => {
    const { applications } = await loadStudioData(queryClient);
    const project = applications.find(({ id }) => id === projectId);

    if (project && !allowsActions(project.actions, contentEditors)) {
      throw redirect({
        to: '/projects/$projectId',
        params: { projectId },
        replace: true,
      });
    }

    await loadStudioScreen('content', { queryClient, projectId });
  },
  ...renderScreen({ component: '*' }),
});
