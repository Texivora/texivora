import { useNavigate, useRouteContext, useSearch } from '@tanstack/react-router';

import { useQuery } from '@tanstack/react-query';

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@management-platform/ui/components/select';

import { Button } from '@management-platform/ui/components/button';

import { useSidebar } from '@management-platform/ui/components/sidebar';

import { listWorkspaces } from '../../../server/functions';

export function WorkspaceSwitcher() {
  const { user } = useRouteContext({ from: '/studio' });
  const { workspace } = useSearch({ from: '/studio' });
  const navigate = useNavigate();
  const { setOpenMobile } = useSidebar();
  const query = useQuery({ queryKey: ['workspaces', user.id], queryFn: () => listWorkspaces() });
  const isUnavailable = workspace && query.isSuccess && !query.data.some((item) => item.id === workspace);

  return (
    <div className="mt-4 space-y-2">
      <Select
        value={workspace ?? 'all'}
        disabled={query.isPending || query.isError}
        onValueChange={(value) => {
          void navigate({ to: '/studio', search: { workspace: value === 'all' ? undefined : value } });
          setOpenMobile(false);
        }}
      >
        <SelectTrigger aria-label="Switch workspace" className="w-full min-w-0 bg-background">
          <SelectValue placeholder={query.isPending ? 'Loading workspaces…' : 'Select workspace'} />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">All applications</SelectItem>
          {isUnavailable ? <SelectItem value={workspace}>Workspace unavailable</SelectItem> : null}
          {query.data?.map((item) => (
            <SelectItem key={item.id} value={item.id}>
              {item.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {query.isError ? (
        <p role="status" className="text-xs text-muted-foreground">
          Unable to load workspaces.{' '}
          <Button variant="link" size="sm" onClick={() => void query.refetch()}>
            Retry
          </Button>
        </p>
      ) : null}
      {query.isSuccess && query.data.length === 0 ? <p className="text-xs text-muted-foreground">No owned workspaces yet.</p> : null}
    </div>
  );
}
