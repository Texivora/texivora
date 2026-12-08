import { useLocation, useNavigate } from '@tanstack/react-router';
import { useWorkspace } from '../-hooks/workspace';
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
        confirmType: undefined,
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
