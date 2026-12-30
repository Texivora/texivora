import { PluginView, useContributions } from '@texivora/plugin-sdk-react';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { workspace } from '@texivora/workspace-plugin';

/** How a plugin shows roles. The first one that does counts. */
function useRoleViews() {
  return useContributions(workspace, 'roles')[0];
}

/** Chooses what someone can do in a project. Needs `WorkspacePlugins`. */
export function PersonRoleChoice(props: {
  workspaceId: string;
  label: string;
  /** Nothing while none is chosen yet. */
  role: string | undefined;
  isDisabled: boolean;
  onChange: (role: string) => void;
}) {
  const roles = useRoleViews();

  return (
    roles && (
      <PluginView
        plugin={roles.plugin}
        view={roles.value.choice}
        props={props}
        loading={<Skeleton className='h-9 w-36' />}
      />
    )
  );
}

type PersonRole = { workspaceId: string; role: string };

/** What the role of someone is called. Needs `WorkspacePlugins`. */
export function PersonRoleName(props: PersonRole) {
  const roles = useRoleViews();

  return (
    roles && (
      <PluginView
        plugin={roles.plugin}
        view={roles.value.name}
        props={props}
        loading={<Skeleton className='inline-block h-3 w-14 align-middle' />}
      />
    )
  );
}

/** What that role lets them do. Needs `WorkspacePlugins`. */
export function PersonRoleSummary(props: PersonRole) {
  const roles = useRoleViews();

  return (
    roles && (
      <PluginView
        plugin={roles.plugin}
        view={roles.value.summary}
        props={props}
        loading={
          <Skeleton className='inline-block h-3 w-56 max-w-full align-middle' />
        }
      />
    )
  );
}
