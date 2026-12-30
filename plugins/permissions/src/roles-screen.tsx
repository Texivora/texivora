import {
  ActionRow,
  ActionRowAction,
  ActionRowDescription,
  ActionRowTitle,
} from '@texivora/action-row-ui-plugin';
import { usePlugin } from '@texivora/plugin-sdk-react';
import { Alert, AlertDescription } from '@texivora/ui/components/alert';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@texivora/ui/components/alert-dialog';
import { Button } from '@texivora/ui/components/button';
import { SettingsGroup } from '@texivora/ui/components/settings';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { Spinner } from '@texivora/ui/components/spinner';
import { Plus } from 'lucide-react';
import { permissions, type Role } from './index';
import { RoleDialog } from './role-dialog';
import { reasonOf, useRoles, useRolesChange, useSummary } from './use-roles';

/** Deletes a role once the owner confirms it. */
function DeleteRole({
  workspaceId,
  role,
}: {
  workspaceId: string;
  role: Role;
}) {
  const { action } = usePlugin(permissions);
  const remove = useRolesChange(workspaceId, () =>
    action('deleteRole', { id: role.id }),
  );

  return (
    <AlertDialog onOpenChange={() => remove.reset()}>
      <AlertDialogTrigger asChild>
        <Button variant='outline' size='sm' aria-label={`Delete ${role.name}`}>
          Delete
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {role.name}?</AlertDialogTitle>
          <AlertDialogDescription>
            People who have this role can’t open their projects anymore, until
            you give them another one.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {remove.isError && (
          <Alert variant='destructive'>
            <AlertDescription>{reasonOf(remove.error)}</AlertDescription>
          </Alert>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <Button
            variant='destructive'
            disabled={remove.isPending}
            onClick={() => remove.mutate(undefined)}
          >
            {remove.isPending && <Spinner />}
            Delete
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function RoleRow({ workspaceId, role }: { workspaceId: string; role: Role }) {
  const summary = useSummary(role);

  return (
    <li>
      <ActionRow>
        <ActionRowTitle>{role.name}</ActionRowTitle>
        <ActionRowDescription>
          {summary ?? (
            <Skeleton className='inline-block h-3 w-56 max-w-full align-middle' />
          )}
        </ActionRowDescription>
        {!role.isDefault && (
          <ActionRowAction>
            <RoleDialog workspaceId={workspaceId} role={role}>
              <Button
                variant='outline'
                size='sm'
                aria-label={`Edit ${role.name}`}
              >
                Edit
              </Button>
            </RoleDialog>
            <DeleteRole workspaceId={workspaceId} role={role} />
          </ActionRowAction>
        )}
      </ActionRow>
    </li>
  );
}

function RolesSkeleton() {
  return (
    <div role='status' aria-label='Loading roles'>
      <ul aria-hidden='true' className='divide-y'>
        {['w-20', 'w-14', 'w-16'].map((width) => (
          <li key={width}>
            <ActionRow>
              <ActionRowTitle>
                <Skeleton className={`my-0.75 h-3.5 ${width}`} />
              </ActionRowTitle>
              <ActionRowDescription>
                <Skeleton className='my-0.5 h-3 w-56 max-w-full' />
              </ActionRowDescription>
            </ActionRow>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The roles that people can get in the projects of a workspace. */
export function RolesScreen({ workspaceId }: { workspaceId: string }) {
  const { data: roles, isError, refetch } = useRoles(workspaceId);

  if (isError) {
    return (
      <Alert variant='destructive'>
        <AlertDescription>
          Unable to load the roles of this workspace.
          <Button variant='link' onClick={() => void refetch()}>
            Retry
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <>
      <SettingsGroup>
        {roles ? (
          <ul className='divide-y'>
            {roles.map((role) => (
              <RoleRow key={role.id} workspaceId={workspaceId} role={role} />
            ))}
          </ul>
        ) : (
          <RolesSkeleton />
        )}
      </SettingsGroup>
      <div className='flex justify-end'>
        <RoleDialog workspaceId={workspaceId}>
          <Button variant='outline' size='sm'>
            <Plus />
            New role
          </Button>
        </RoleDialog>
      </div>
    </>
  );
}
