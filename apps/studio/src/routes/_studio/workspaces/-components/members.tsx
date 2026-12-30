import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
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
import { Badge } from '@texivora/ui/components/badge';
import { Button } from '@texivora/ui/components/button';
import { SettingsGroup, SettingsRow } from '@texivora/ui/components/settings';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { Spinner } from '@texivora/ui/components/spinner';
import { cn } from '@texivora/ui/lib/utils';
import { Fragment, type ReactNode, useState } from 'react';
import {
  listWorkspaceMembers,
  removeWorkspaceMember,
} from '../../../../server/functions';
import { WorkspacePlugins } from '../../-components/plugins/studio-plugins';
import { useSettingsWorkspace } from '../../-settings/use-settings';
import { notify } from '../../-utils/notify';
import { PersonRoleName } from '../../applications/-components/person-role';

type Member = Awaited<ReturnType<typeof listWorkspaceMembers>>[number];

function membersQueryOptions(workspaceId: string) {
  return {
    queryKey: ['workspace-members', workspaceId],
    queryFn: () => listWorkspaceMembers({ data: { workspaceId } }),
  };
}

/** What a member can open, such as `Shop (Designer), Blog (Viewer)`. */
function MemberAccess({
  workspaceId,
  member: { isOwner, projects },
}: {
  workspaceId: string;
  member: Member;
}) {
  if (isOwner) {
    return 'Can do everything in this workspace.';
  }

  if (projects.length === 0) {
    return 'No projects shared.';
  }

  return projects.map(({ id, name, role }, index) => (
    <Fragment key={id}>
      {index > 0 && ', '}
      {name} (<PersonRoleName workspaceId={workspaceId} role={role} />)
    </Fragment>
  ));
}

function MemberRow({ children }: { children: ReactNode }) {
  return (
    <li>
      <SettingsRow>{children}</SettingsRow>
    </li>
  );
}

function MembersSkeleton() {
  return (
    <div role='status' aria-label='Loading members'>
      <ul aria-hidden='true' className='divide-y'>
        {['w-44', 'w-36'].map((width) => (
          <MemberRow key={width}>
            <div className='min-w-0'>
              <div className='flex h-5 items-center'>
                <Skeleton className={cn('h-3.5', width)} />
              </div>
              <div className='flex h-4 items-center'>
                <Skeleton className='h-3 w-56 max-w-full' />
              </div>
            </div>
            <div className='flex sm:justify-end'>
              <Skeleton className='h-8 w-20' />
            </div>
          </MemberRow>
        ))}
      </ul>
    </div>
  );
}

/** Takes someone out of the workspace, once the owner confirms it. */
function RemoveMember({ member }: { member: Member }) {
  const workspace = useSettingsWorkspace();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const remove = useMutation({
    mutationFn: () =>
      removeWorkspaceMember({
        data: { workspaceId: workspace.id, userId: member.id },
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: membersQueryOptions(workspace.id).queryKey,
        }),
        queryClient.invalidateQueries({ queryKey: ['application-access'] }),
      ]);
      setOpen(false);
      notify.success(`Removed ${member.email}`);
    },
    onError: () => notify.error('Not removed', 'Please try again.'),
  });

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>
        <Button
          variant='outline'
          size='sm'
          aria-label={`Remove ${member.email}`}
        >
          Remove
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remove {member.email}?</AlertDialogTitle>
          <AlertDialogDescription>
            They can no longer open any project in {workspace.name}, and
            invitations they have not accepted stop working. What they made
            stays.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <Button
            variant='destructive'
            disabled={remove.isPending}
            onClick={() => remove.mutate()}
          >
            {remove.isPending && <Spinner />}
            Remove
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Who belongs to the workspace, and what each of them can open. */
export function WorkspaceMembers() {
  const workspace = useSettingsWorkspace();
  const members = useQuery(membersQueryOptions(workspace.id));

  if (members.isError) {
    return (
      <Alert variant='destructive'>
        <AlertDescription>
          Unable to load members.
          <Button variant='link' onClick={() => void members.refetch()}>
            Retry
          </Button>
        </AlertDescription>
      </Alert>
    );
  }

  return (
    <SettingsGroup>
      {members.isPending ? (
        <MembersSkeleton />
      ) : (
        <WorkspacePlugins workspaceId={workspace.id}>
          <ul className='divide-y'>
            {members.data.map((member) => (
              <MemberRow key={member.id}>
                <div className='min-w-0'>
                  <p className='truncate text-sm'>{member.email}</p>
                  <div className='text-xs text-muted-foreground'>
                    <MemberAccess workspaceId={workspace.id} member={member} />
                  </div>
                </div>
                <div className='flex sm:justify-end'>
                  {member.isOwner ? (
                    <Badge variant='secondary'>Owner</Badge>
                  ) : (
                    <RemoveMember member={member} />
                  )}
                </div>
              </MemberRow>
            ))}
          </ul>
        </WorkspacePlugins>
      )}
    </SettingsGroup>
  );
}
