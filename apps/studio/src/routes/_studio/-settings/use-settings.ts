import { useLocation, useNavigate, useSearch } from '@tanstack/react-router';
import { useStudioTabs } from '../-components/tabs/state';
import { useWorkspace } from '../-hooks/workspace';
import { settingsLocation } from './location';

export function useSettings() {
  const { settingsQuery, workspace: workspaceFilter } = useSearch({
    strict: false,
  });
  const data = useWorkspace();
  const navigate = useNavigate();
  const tabs = useStudioTabs();
  const pathname = useLocation({ select: (location) => location.pathname });
  const location = settingsLocation(pathname);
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
    if (!location.base && !tabs.tabs.length) {
      void navigate({ to: '/', search: {} });

      return;
    }

    const page = /^\/projects\/([^/]+)\/pages\/([^/]+)$/.exec(location.base);
    const project = /^\/projects\/([^/]+)$/.exec(location.base);
    const workspace = /^\/workspaces\/([^/]+)$/.exec(location.base);

    if (page) {
      void navigate({
        to: '/projects/$projectId/pages/$pageId',
        params: { projectId: page[1]!, pageId: page[2]! },
        search: (previous) => ({
          node: previous.node,
          view: previous.view,
          inspector: previous.inspector,
          canvas: previous.canvas,
          pages: previous.pages,
          zoom: previous.zoom,
          sideZoom: previous.sideZoom,
          pane: previous.pane,
          selection: previous.selection,
          projectSidebar: previous.projectSidebar,
        }),
      });

      return;
    }

    if (project) {
      void navigate({
        to: '/projects/$projectId',
        params: { projectId: project[1]! },
        search: {},
      });

      return;
    }

    if (workspace) {
      void navigate({
        to: '/workspaces/$workspaceId',
        params: { workspaceId: workspace[1]! },
        search: {},
      });

      return;
    }

    if (location.base === '/workspaces') {
      void navigate({ to: '/workspaces', search: {} });

      return;
    }

    if (location.base === '/projects') {
      void navigate({ to: '/projects', search: {} });

      return;
    }

    if (applicationId) {
      void navigate({
        to: '/projects/$projectId',
        params: { projectId: applicationId },
        search: {},
      });

      return;
    }

    if (scope?.workspaceId) {
      void navigate({
        to: '/workspaces/$workspaceId',
        params: { workspaceId: scope.workspaceId },
        search: {},
      });

      return;
    }

    void navigate({ to: '/projects', search: {} });
  }

  return {
    ...data,
    selectedId,
    selected,
    applicationId,
    application,
    scope,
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
