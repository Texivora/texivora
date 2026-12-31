import type { ReactNode } from 'react';
import { WorkspaceAvatar } from '../../routes/_studio/-components/navigation/workspace-avatar';
import { ApplicationIcon } from '../../routes/_studio/-components/projects/icon';
import { useWorkspace } from '../../routes/_studio/-hooks/workspace';
import type { Notification } from '../../routes/_studio/-utils/notifications';

/** The project a notification is from, and a link to what it is about. */
export function NotificationPlace({
  item,
  children,
}: {
  item: Notification;
  children: ReactNode;
}) {
  const { workspaces, applications } = useWorkspace();
  const project = applications.data?.find(({ id }) => id === item.projectId);
  const workspace = workspaces.data?.find(({ id }) => id === item.workspaceId);

  return (
    <div className='flex min-w-0 items-center gap-1.5 overflow-hidden text-muted-foreground'>
      {(workspaces.data?.length ?? 0) > 1 && (
        <>
          <WorkspaceAvatar
            name={item.workspace}
            imageUrl={workspace?.imageUrl}
            className='size-4 shrink-0 text-[8px]'
          />
          <span className='truncate'>{item.workspace}</span>
          <span aria-hidden='true'>/</span>
        </>
      )}
      <ApplicationIcon
        name={item.project}
        url={project?.icon.url ?? null}
        monogramColor={project?.icon.monogramColor ?? null}
        className='size-4 shrink-0 text-[8px]'
      />
      <span className='truncate'>{item.project}</span>
      <span aria-hidden='true'>/</span>
      {children}
    </div>
  );
}
