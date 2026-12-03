import {
  useLocation,
  useNavigate,
  useParams,
  useSearch,
} from '@tanstack/react-router';
import { useWorkspace } from '../-hooks/workspace';

export function useSettings() {
  const { settingsQuery, workspace: workspaceFilter } = useSearch({
    strict: false,
  });
  const { workspaceId, applicationId } = useParams({ strict: false });
  const data = useWorkspace();
  const navigate = useNavigate();
  const pathname = useLocation({ select: (location) => location.pathname });
  const section = pathname.includes('/settings/applications')
    ? 'applications'
    : pathname.includes('/settings/appearance')
      ? 'appearance'
      : 'workspaces';
  const isHub = pathname.replace(/\/$/, '') === '/settings';
  const isNew = pathname.endsWith('/applications/new');
  const isDetail = Boolean(workspaceId || applicationId);
  const isOpen = pathname.startsWith('/settings');
  const application = data.applications.data?.find(
    (item) => item.id === applicationId,
  );

  function close() {
    if (applicationId) {
      void navigate({
        to: '/applications/$applicationId',
        params: { applicationId },
      });

      return;
    }

    if (workspaceId) {
      void navigate({
        to: '/workspaces/$workspaceId',
        params: { workspaceId },
      });

      return;
    }

    void navigate({ to: '/applications' });
  }

  return {
    ...data,
    isHub,
    isNew,
    workspaceFilter,
    section,
    isDetail,
    isOpen,
    application,
    settingsQuery: settingsQuery ?? '',
    close,
  };
}
