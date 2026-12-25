import type { QueryClient } from '@tanstack/react-query';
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
