import { Link, useNavigate, useParams, useRouteContext } from '@tanstack/react-router';

import { useQuery } from '@tanstack/react-query';

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@management-platform/ui/components/select';

import { Button } from '@management-platform/ui/components/button';

import { useSidebar } from '@management-platform/ui/components/sidebar';

import { listApplications, listWorkspaces } from '../../../server/functions';

export function WorkspaceSwitcher() {
  const { user } = useRouteContext({ from: '/studio' });
  const { workspaceId, applicationId } = useParams({ strict: false });
  const navigate = useNavigate();
  const { setOpenMobile } = useSidebar();
  const query = useQuery({ queryKey: ['workspaces', user.id], queryFn: () => listWorkspaces() });
  const applications = useQuery({ queryKey: ['applications', user.id], queryFn: () => listApplications() });
  const selectedWorkspace = workspaceId ?? applications.data?.find((application) => application.id === applicationId)?.workspaceId;
  const selected = query.data?.some((workspace) => workspace.id === selectedWorkspace) ? selectedWorkspace : 'all';

  return (
    <div className="space-y-2">
      <Select
        value={selected}
        disabled={query.isPending || query.isError}
        onValueChange={(value) => {
          if (value === 'manage') {
            void navigate({ to: '/studio/workspaces' });
          } else if (value === 'all') {
            void navigate({ to: '/studio/applications' });
          } else {
            void navigate({ to: '/studio/workspaces/$workspaceId', params: { workspaceId: value } });
          }

          setOpenMobile(false);
        }}
      >
        <SelectTrigger aria-label="Switch workspace" className="h-11 w-full min-w-0 bg-background font-medium shadow-none">
          <SelectValue placeholder="Select workspace" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All applications</SelectItem>
          {query.data?.map((workspace) => (
            <SelectItem key={workspace.id} value={workspace.id}>
              {workspace.name}
            </SelectItem>
          ))}
          <SelectItem value="manage">Manage workspaces…</SelectItem>
        </SelectContent>
      </Select>
      {query.isError ? (
        <p role="status" className="text-xs text-muted-foreground">
          Unable to load workspaces.
          <Button variant="link" size="sm" onClick={() => void query.refetch()}>
            Retry
          </Button>
        </p>
      ) : query.isSuccess && query.data.length === 0 ? (
        <Button variant="link" size="sm" className="h-auto px-1 text-xs" asChild>
          <Link to="/studio/workspaces" search={{ editor: 'new' }} onClick={() => setOpenMobile(false)}>
            Create your first workspace
          </Link>
        </Button>
      ) : null}
    </div>
  );
}
