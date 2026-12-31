import { Link } from '@tanstack/react-router';
import { Button } from '@texivora/button-ui-plugin';
import { cn } from '@texivora/ui/lib/utils';
import { Table2 } from 'lucide-react';
import { useNotificationControl } from '../../routes/_studio/-hooks/notification-control';
import {
  isUnfinished,
  type SampleNotification,
} from '../../routes/_studio/-utils/notifications';
import { ClearNotification } from './clear';
import { NotificationPlace } from './place';
import {
  type NotificationState,
  NotificationStatus,
  notificationState,
  notificationStates,
} from './status';

/** How each of the job's items is shown. */
const itemStates: Record<
  SampleNotification['items'][number],
  NotificationState
> = {
  added: 'completed',
  generating: 'running',
  failed: 'failed',
  paused: 'paused',
  stopped: 'stopped',
  waiting: 'waiting',
  'not added': 'queued',
  queued: 'queued',
};

/** Sample data being generated, or how it ended. */
export function SampleNotificationCard({ item }: { item: SampleNotification }) {
  const action = useNotificationControl();
  const state = notificationState(item);
  const theme = notificationStates[state];
  const active = isUnfinished(item);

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
              <Button
                isIconOnly
                look='ghost'
                size='tiny'
                icon={item.command === 'paused' ? 'play' : 'pause'}
                label={
                  item.command === 'paused'
                    ? 'Resume generation'
                    : 'Pause generation'
                }
                isDisabled={action.isPending}
                onPress={() =>
                  action.mutate({
                    data: {
                      id: item.id,
                      action: item.command === 'paused' ? 'resume' : 'pause',
                    },
                  })
                }
              />
              <Button
                isIconOnly
                look='ghost'
                size='tiny'
                icon='square'
                label='Stop generation'
                isDisabled={action.isPending}
                onPress={() =>
                  action.mutate({ data: { id: item.id, action: 'stop' } })
                }
              />
            </>
          )}
          {!active && <ClearNotification item={item} />}
        </div>
      </div>
      <NotificationPlace item={item}>
        <Link
          to='/projects/$projectId/data/$collectionId'
          params={{
            projectId: item.projectId,
            collectionId: item.collectionId,
          }}
          className='flex min-w-0 items-center gap-1.5 hover:text-foreground'
        >
          <Table2 className='size-3.5 shrink-0' />
          <span className='truncate'>{item.collection}</span>
          <span className='sr-only'>Open collection</span>
        </Link>
      </NotificationPlace>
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
        <p className='text-warning'>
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
          {item.items.map((status, index) => (
            <li
              key={index}
              className='flex items-center justify-between gap-2 py-0.5'
            >
              <span className='tabular-nums text-muted-foreground'>
                Item {index + 1}
              </span>
              <NotificationStatus state={itemStates[status]} />
            </li>
          ))}
        </ol>
      </details>
    </li>
  );
}
