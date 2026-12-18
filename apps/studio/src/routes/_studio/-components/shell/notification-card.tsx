import { Link } from '@tanstack/react-router';
import { cn } from '@texivora/ui/lib/utils';
import { Pause, Play, Square, Table2, X } from 'lucide-react';
import { useNotificationControl } from '../../-hooks/notification-control';
import { useWorkspace } from '../../-hooks/workspace';
import type { Notification } from '../../-utils/notifications';
import { WorkspaceAvatar } from '../navigation/workspace-avatar';
import { ApplicationIcon } from '../projects/icon';
import { NotificationAction } from './notification-action';
import {
  type NotificationState,
  NotificationStatus,
  notificationState,
  notificationStates,
} from './notification-status';

export function NotificationCard({ item }: { item: Notification }) {
  const { workspaces, applications } = useWorkspace();
  const action = useNotificationControl();
  const state = notificationState(item);
  const theme = notificationStates[state];
  const active =
    ['queued', 'running'].includes(item.status) && item.command !== 'stopped';
  const project = applications.data?.find(
    (project) => project.id === item.projectId,
  );
  const workspace = workspaces.data?.find(
    (workspace) => workspace.id === item.workspaceId,
  );

  return (
    <li
      aria-label={`${item.title}: ${item.collection}`}
      className='grid gap-2 py-3 text-xs'
    >
      <div className='flex items-center gap-2'>
        <NotificationStatus state={state} />
        <span className='min-w-0 flex-1 truncate text-sm font-medium'>
          {item.title}
        </span>
        <div className='flex items-center gap-0.5 text-muted-foreground'>
          {active && (
            <>
              <NotificationAction
                label={
                  item.command === 'paused'
                    ? 'Resume generation'
                    : 'Pause generation'
                }
                disabled={action.isPending}
                onClick={() =>
                  action.mutate({
                    data: {
                      id: item.id,
                      action: item.command === 'paused' ? 'resume' : 'pause',
                    },
                  })
                }
              >
                {item.command === 'paused' ? <Play /> : <Pause />}
              </NotificationAction>
              <NotificationAction
                label='Stop generation'
                disabled={action.isPending}
                onClick={() =>
                  action.mutate({ data: { id: item.id, action: 'stop' } })
                }
              >
                <Square />
              </NotificationAction>
            </>
          )}
          {!active && (
            <NotificationAction
              label='Clear notification'
              disabled={action.isPending}
              onClick={() =>
                action.mutate({ data: { id: item.id, action: 'clear' } })
              }
            >
              <X />
            </NotificationAction>
          )}
        </div>
      </div>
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
        <Link
          to='/projects/$projectId/data/$collectionId'
          params={{
            projectId: item.projectId,
            collectionId: item.collectionId,
          }}
          search={{ env: 'development' }}
          className='flex min-w-0 items-center gap-1.5 hover:text-foreground'
        >
          <Table2 className='size-3.5 shrink-0' />
          <span className='truncate'>{item.collection}</span>
          <span className='sr-only'>Open collection</span>
        </Link>
      </div>
      {active && (
        <div
          role='progressbar'
          aria-label={`Sample data for ${item.collection}`}
          aria-valuenow={item.completed}
          aria-valuemin={0}
          aria-valuemax={item.total}
          className='h-1 overflow-hidden rounded-full bg-muted'
        >
          <div
            className={cn(
              'h-full transition-[width] motion-reduce:transition-none',
              theme.color,
            )}
            style={{
              width: `${Math.min(100, (item.completed / item.total) * 100)}%`,
              backgroundColor: 'currentColor',
            }}
          />
        </div>
      )}
      <div className='flex items-center justify-between gap-2 text-muted-foreground'>
        <span className='tabular-nums'>
          {item.completed} added
          {item.completed < item.total &&
            ` · ${item.total - item.completed} ${state === 'stopped' || state === 'failed' ? 'not added' : 'left'}`}
        </span>
      </div>
      {state === 'waiting' && item.providerWaitUntil && (
        <p className='text-amber-700 dark:text-amber-400'>
          Limit reached · retry after{' '}
          <time
            dateTime={new Date(item.providerWaitUntil).toISOString()}
            title={new Date(item.providerWaitUntil).toLocaleString()}
          >
            {new Date(item.providerWaitUntil).toLocaleTimeString([], {
              hour: 'numeric',
              minute: '2-digit',
            })}
          </time>
        </p>
      )}
      {state === 'paused' && (
        <p className='text-muted-foreground'>
          Paused. Items in progress may finish.
        </p>
      )}
      {state === 'stopped' && (
        <p className='text-muted-foreground'>Added items are kept.</p>
      )}
      {state === 'failed' && (
        <p className='text-muted-foreground'>
          Couldn’t finish. Added items are kept.
        </p>
      )}
      <details>
        <summary className='cursor-pointer text-muted-foreground'>
          Item statuses
        </summary>
        <ol className='mt-2 grid max-h-32 grid-cols-2 gap-x-4 gap-y-1 overflow-y-auto'>
          {item.items.map((status, index) => {
            const itemState: NotificationState =
              status === 'added'
                ? 'completed'
                : status === 'generating'
                  ? 'running'
                  : status === 'failed'
                    ? 'failed'
                    : status === 'paused'
                      ? 'paused'
                      : status === 'stopped'
                        ? 'stopped'
                        : status === 'waiting'
                          ? 'waiting'
                          : 'queued';

            return (
              <li
                key={index}
                className='flex items-center justify-between gap-2 py-0.5'
              >
                <span className='tabular-nums text-muted-foreground'>
                  Item {index + 1}
                </span>
                <NotificationStatus state={itemState} />
              </li>
            );
          })}
        </ol>
      </details>
    </li>
  );
}
