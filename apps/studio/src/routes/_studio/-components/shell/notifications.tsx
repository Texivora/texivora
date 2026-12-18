import { getRouteApi } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from '@texivora/ui/components/popover';
import { Bell, ListX } from 'lucide-react';
import { useNotificationControl } from '../../-hooks/notification-control';
import { useNotifications } from '../../-utils/notifications';
import { NotificationAction } from './notification-action';
import { NotificationCard } from './notification-card';
import { NotificationFilters } from './notification-filters';

const route = getRouteApi('/_studio');

export function Notifications() {
  const notifications = useNotifications().filter(
    (item) =>
      !item.dismissedAt ||
      (['queued', 'running'].includes(item.status) &&
        item.command !== 'stopped'),
  );
  const control = useNotificationControl();
  const { notificationWorkspace, notificationProject } = route.useSearch();
  const shown = notifications.filter(
    (item) =>
      (!notificationWorkspace || item.workspaceId === notificationWorkspace) &&
      (!notificationProject || item.projectId === notificationProject),
  );
  const running = notifications.filter(
    (item) =>
      ['queued', 'running'].includes(item.status) && item.command === 'active',
  ).length;
  const finished = shown.filter(
    (item) =>
      ['completed', 'failed'].includes(item.status) ||
      item.command === 'stopped',
  );

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          type='button'
          variant='ghost'
          size='icon-sm'
          aria-label={
            running ? `Notifications, ${running} running` : 'Notifications'
          }
          className='relative shrink-0'
        >
          <Bell />
          {running > 0 && (
            <span className='absolute top-0 right-0 size-2 rounded-full bg-blue-500' />
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align='end'
        className='w-[25rem] max-w-[calc(100vw-2rem)] gap-0 px-4 py-2'
      >
        <div className='flex items-center justify-between gap-2 border-b py-1.5'>
          <PopoverTitle>Notifications</PopoverTitle>
          <div className='flex items-center gap-1'>
            <NotificationAction
              label='Clear finished notifications'
              disabled={!finished.length || control.isPending}
              onClick={() =>
                finished.forEach((item) =>
                  control.mutate({ data: { id: item.id, action: 'clear' } }),
                )
              }
            >
              <ListX />
            </NotificationAction>
            <NotificationFilters />
          </div>
        </div>
        <ul
          aria-label='Notifications'
          className='max-h-[min(34rem,70vh)] divide-y overflow-y-auto'
        >
          {shown.map((item) => (
            <NotificationCard key={item.id} item={item} />
          ))}
        </ul>
        {!shown.length && (
          <p className='py-8 text-center text-sm text-muted-foreground'>
            {notificationWorkspace || notificationProject
              ? 'No matching notifications.'
              : 'No notifications yet.'}
          </p>
        )}
      </PopoverContent>
    </Popover>
  );
}
