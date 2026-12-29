import { useSuspenseQuery } from '@tanstack/react-query';
import {
  getRouteApi,
  notFound,
  useLocation,
  useNavigate,
} from '@tanstack/react-router';
import { useWorkspace } from '../-hooks/workspace';
import {
  applicationQueryOptions,
  workspaceQueryOptions,
} from '../-utils/queries';
import { settingsLocation } from './location';

export function useSettings() {
  const search = useLocation({ select: (location) => location.search });
  const {
    settingsQuery,
    workspace: workspaceFilter,
    settings,
    fromWorkspace,
  } = search;
  const data = useWorkspace();
  const navigate = useNavigate();
  const location = settingsLocation(
    settings === undefined
      ? ''
      : `/settings/${settings === 'index' ? '' : settings}`,
  );
  const scope = location.scope;
  const applicationId = location.isOpen
    ? scope?.applicationId
    : data.applicationId;
  const application = data.applications.data?.find(
    (item) => item.id === applicationId,
  );
  const selectedId = location.isOpen
    ? (scope?.workspaceId ?? application?.workspaceId)
    : data.selectedId;
  const selected = data.workspaces.data?.find(
    (workspace) => workspace.id === selectedId,
  );

  function close() {
    void navigate({
      to: '.',
      replace: true,
      resetScroll: false,
      search: (previous) => ({
        ...previous,
        settings: undefined,
        fromWorkspace: undefined,
        settingsQuery: undefined,
        workspace: undefined,
        icon: undefined,
        role: undefined,
      }),
    });
  }

  return {
    ...data,
    selectedId,
    selected,
    applicationId,
    application,
    scope,
    parentWorkspaceId:
      scope?.section === 'applications' &&
      selected &&
      fromWorkspace === selected.id
        ? selected.id
        : undefined,
    section: scope?.section ?? 'workspaces',
    isHub: scope?.isHub ?? false,
    isNew: scope?.isNew ?? false,
    isDetail: Boolean(scope?.workspaceId || scope?.applicationId),
    isOpen: location.isOpen,
    workspaceFilter,
    settingsQuery: settingsQuery ?? '',
    close,
  };
}

const studioRoute = getRouteApi('/_studio');

/** What the settings overlay shows, as the studio route loaded it. */
export function useLoadedSettings() {
  return studioRoute.useLoaderData({ select: (data) => data.settings });
}

/**
 * The application the settings show, with its workspace. The route checked
 * both are yours; if one goes away while the settings are open, the overlay
 * shows it as unavailable.
 */
export function useSettingsApplication() {
  const applicationId = useLoadedSettings()?.scope?.applicationId;
  const { data: applications } = useSuspenseQuery(applicationQueryOptions());
  const { data: workspaces } = useSuspenseQuery(workspaceQueryOptions());
  const application = applications.find((item) => item.id === applicationId);
  const workspace = workspaces.find(
    (item) => item.id === application?.workspaceId,
  );

  if (!application || !workspace) {
    throw notFound();
  }

  return { application, workspace };
}

/** The workspace the settings show; see `useSettingsApplication`. */
export function useSettingsWorkspace() {
  const workspaceId = useLoadedSettings()?.scope?.workspaceId;
  const { data: workspaces } = useSuspenseQuery(workspaceQueryOptions());
  const workspace = workspaces.find((item) => item.id === workspaceId);

  if (!workspace) {
    throw notFound();
  }

  return workspace;
}
