import { getRouteApi } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from '@texivora/ui/components/popover';
import { cn } from '@texivora/ui/lib/utils';
import { Bell, ListX } from 'lucide-react';
import { useMemo } from 'react';
import { useClearNotification } from '../../-hooks/clear-notification';
import { useDraftAlerts } from '../../-hooks/draft-alerts';
import { useSaveAlerts } from '../../-hooks/save-alerts';
import {
  isRunning,
  isUnfinished,
  type Notification,
  useNotifications,
} from '../../-utils/notifications';
import { DraftNotificationCard } from './draft-notification-card';
import { NotificationAction } from './notification-action';
import { NotificationFilters } from './notification-filters';
import { PluginNotificationCard } from './plugin-notification-card';
import { SampleNotificationCard } from './sample-notification-card';
import { SavedNotificationCard } from './saved-notification-card';

const route = getRouteApi('/_studio');

export function Notifications() {
  const all = useNotifications();
  const notifications = all.filter(
    (item) => item.kind !== 'sample' || !item.dismissedAt || isUnfinished(item),
  );
  const clear = useClearNotification();
  const { notificationWorkspace, notificationProject } = route.useSearch();
  const shown = notifications.filter(
    (item) =>
      (!notificationWorkspace || item.workspaceId === notificationWorkspace) &&
      (!notificationProject || item.projectId === notificationProject),
  );
  const running = notifications.filter(isRunning).length;
  const drafts = useMemo(
    () => all.filter((item) => item.kind === 'draft'),
    [all],
  );
  const saves = useMemo(
    () => all.filter((item) => item.kind === 'saved'),
    [all],
  );
  const finished = shown
    .filter((item) => item.kind !== 'draft')
    .filter((item) => !isUnfinished(item));
  const closeDraftAlerts = useDraftAlerts(drafts);
  const closeSaveAlerts = useSaveAlerts(saves);

  return (
    <Popover
      onOpenChange={(open) => {
        // The list shows the same, and the alerts would cover it.
        if (open) {
          closeDraftAlerts();
          closeSaveAlerts();
        }
      }}
    >
      <PopoverTrigger asChild>
        <Button
          type='button'
          variant='ghost'
          size='icon-sm'
          aria-label={[
            'Notifications',
            drafts.length > 0 && `${drafts.length} to review`,
            saves.length > 0 && `${saves.length} saved by agents`,
            running > 0 && `${running} running`,
          ]
            .filter(Boolean)
            .join(', ')}
          className='relative shrink-0'
        >
          <Bell />
          {drafts.length > 0 ? (
            <span className='absolute -top-0.5 -right-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-info px-1 text-[10px] font-semibold text-background'>
              {drafts.length}
            </span>
          ) : (
            (running > 0 || saves.length > 0) && (
              <span
                className={cn(
                  'absolute top-0 right-0 size-2 rounded-full',
                  running > 0 ? 'bg-info' : 'bg-success',
                )}
              />
            )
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
              disabled={!finished.length || clear.isPending}
              onClick={() =>
                finished.forEach((item) => {
                  clear.mutate(item);
                })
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

function NotificationCard({ item }: { item: Notification }) {
  switch (item.kind) {
    case 'draft':
      return <DraftNotificationCard item={item} />;
    case 'plugin':
      return <PluginNotificationCard item={item} />;
    case 'sample':
      return <SampleNotificationCard item={item} />;
    case 'saved':
      return <SavedNotificationCard item={item} />;
  }
}
