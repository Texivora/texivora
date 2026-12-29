import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { projectRole } from '@texivora/kernel';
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
import { SettingsGroup, SettingsRow } from '@texivora/ui/components/settings';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { Spinner } from '@texivora/ui/components/spinner';
import { Plus } from 'lucide-react';
import type { ReactNode } from 'react';
import { deleteWorkspaceRole } from '../../../../server/functions';
import { useSettingsWorkspace } from '../../-settings/use-settings';
import {
  describeRole,
  projectRoles,
  type WorkspaceRole,
  workspaceRolesQueryOptions,
} from '../../applications/-components/roles';
import { RoleDialog } from './role-dialog';

function RoleRow({ children }: { children: ReactNode }) {
  return (
    <li>
      <SettingsRow>{children}</SettingsRow>
    </li>
  );
}

function RoleText({ name, text }: { name: string; text: string }) {
  return (
    <div className='min-w-0'>
      <p className='truncate text-sm'>{name}</p>
      <p className='text-xs text-muted-foreground'>{text}</p>
    </div>
  );
}

function RolesSkeleton() {
  return (
    <li role='status' aria-label='Loading roles'>
      <SettingsRow aria-hidden='true'>
        <div className='min-w-0'>
          <div className='flex h-5 items-center'>
            <Skeleton className='h-3.5 w-24' />
          </div>
          <div className='flex h-4 items-center'>
            <Skeleton className='h-3 w-56 max-w-full' />
          </div>
        </div>
        <div className='flex gap-2 sm:justify-end'>
          <Skeleton className='h-8 w-13' />
          <Skeleton className='h-8 w-17' />
        </div>
      </SettingsRow>
    </li>
  );
}

/** Deletes a role once the owner confirms it. */
function DeleteRole({ role }: { role: WorkspaceRole }) {
  const workspace = useSettingsWorkspace();
  const queryClient = useQueryClient();
  const remove = useMutation({
    mutationFn: () =>
      deleteWorkspaceRole({
        data: { workspaceId: workspace.id, roleId: role.id },
      }),
    // The dialog goes away with the row of the role.
    onSuccess: () =>
      queryClient.invalidateQueries({
        queryKey: workspaceRolesQueryOptions(workspace.id).queryKey,
      }),
  });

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
            Nobody can get this role anymore. People who have it need another
            one first.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {remove.isError && (
          <Alert variant='destructive'>
            <AlertDescription>{remove.error.message}</AlertDescription>
          </Alert>
        )}
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <Button
            variant='destructive'
            disabled={remove.isPending}
            onClick={() => remove.mutate()}
          >
            {remove.isPending && <Spinner />}
            Delete
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** The roles that people can get in the projects of the workspace. */
export function WorkspaceRoles() {
  const workspace = useSettingsWorkspace();
  const roles = useQuery(workspaceRolesQueryOptions(workspace.id));

  return (
    <>
      <SettingsGroup>
        <ul className='divide-y'>
          {projectRole.options.map((role) => (
            <RoleRow key={role}>
              <RoleText
                name={projectRoles[role].label}
                text={projectRoles[role].description}
              />
            </RoleRow>
          ))}
          {roles.isPending && <RolesSkeleton />}
          {roles.data?.map((role) => (
            <RoleRow key={role.id}>
              <RoleText name={role.name} text={describeRole(role)} />
              <div className='flex gap-2 sm:justify-end'>
                <RoleDialog role={role}>
                  <Button
                    variant='outline'
                    size='sm'
                    aria-label={`Edit ${role.name}`}
                  >
                    Edit
                  </Button>
                </RoleDialog>
                <DeleteRole role={role} />
              </div>
            </RoleRow>
          ))}
        </ul>
      </SettingsGroup>
      {roles.isError && (
        <Alert variant='destructive'>
          <AlertDescription>
            Unable to load the roles of this workspace.
            <Button variant='link' onClick={() => void roles.refetch()}>
              Retry
            </Button>
          </AlertDescription>
        </Alert>
      )}
      <div className='flex justify-end'>
        <RoleDialog>
          <Button variant='outline' size='sm'>
            <Plus />
            New role
          </Button>
        </RoleDialog>
      </div>
    </>
  );
}
