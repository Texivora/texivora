import type { QueryClient } from '@tanstack/react-query';
import { contributionsTo } from '@texivora/plugin-sdk';
import { studio } from '@texivora/studio-plugin';
import { includedFeatures, loadViews } from '../../../lib/plugins';
import { loadStudioData } from '../-utils/queries';
import { settingsLocation } from './location';
import { agentsQueryOptions } from './queries';

/**
 * What the settings overlay shows, from the `settings` search param: its
 * scope, and whether the workspace or application it names is yours to
 * manage. Undefined while settings are closed.
 */
export async function loadSettings(
  queryClient: QueryClient,
  settings: string | undefined,
) {
  if (settings === undefined) {
    return undefined;
  }

  const { scope } = settingsLocation(
    `/settings/${settings === 'index' ? '' : settings}`,
  );

  if (!scope) {
    return { scope, available: false };
  }

  if (scope.section === 'agents') {
    await queryClient.ensureQueryData(agentsQueryOptions);
  }

  // So that the page of a plugin is there at once.
  await Promise.all(
    includedFeatures
      .filter(({ plugin }) =>
        contributionsTo(plugin, studio, 'settingsPages').some(
          ({ key }) => key === scope.section,
        ),
      )
      .map(({ plugin }) => loadViews(plugin)),
  );

  const { workspaces, applications } = await loadStudioData(queryClient);
  const owns = (workspaceId: string | undefined) =>
    workspaces.some((workspace) => workspace.id === workspaceId);

  if (scope.applicationId) {
    const application = applications.find(
      (item) => item.id === scope.applicationId,
    );

    return { scope, available: owns(application?.workspaceId) };
  }

  if (scope.workspaceId) {
    return { scope, available: owns(scope.workspaceId) };
  }

  return { scope, available: true };
}
