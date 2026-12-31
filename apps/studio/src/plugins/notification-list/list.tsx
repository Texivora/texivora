import { getRouteApi } from '@tanstack/react-router';
import { Heading } from '@texivora/base-ui-plugin';
import { Button } from '@texivora/button-ui-plugin';
import { Popover } from '@texivora/popover-ui-plugin';
import { useClearNotification } from '../../routes/_studio/-hooks/clear-notification';
import { useNotifications } from '../../routes/_studio/-hooks/notifications';
import {
  isDecision,
  isUnfinished,
  type Notification,
} from '../../routes/_studio/-utils/notifications';
import { Bell } from './bell';
import { CallNotificationCard } from './call-card';
import { DraftNotificationCard } from './draft-card';
import { NotificationFilters } from './filters';
import { PluginNotificationCard } from './plugin-card';
import { SampleNotificationCard } from './sample-card';
import { SavedNotificationCard } from './saved-card';

const route = getRouteApi('/_studio');

export function Notifications() {
  const { notifications: all, closeAlerts } = useNotifications();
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
  const finished = shown
    .filter((item) => !isDecision(item))
    .filter((item) => !isUnfinished(item));

  return (
    <Popover
      label='Notifications'
      align='end'
      css={{
        root: 'width: 25rem; max-width: calc(100vw - 2rem); gap: 0; padding: 0.5rem 1rem;',
      }}
      // The list shows the same, and the alerts would cover it.
      onOpen={closeAlerts}
      trigger={Bell}
    >
      <div className='flex items-center justify-between gap-2 border-b py-1.5'>
        <Heading level='2' content='Notifications' />
        <div className='flex items-center gap-1'>
          <Button
            isIconOnly
            look='ghost'
            size='tiny'
            icon='list-x'
            label='Clear finished notifications'
            isDisabled={!finished.length || clear.isPending}
            onPress={() =>
              finished.forEach((item) => {
                clear.mutate(item);
              })
            }
          />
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
    </Popover>
  );
}

function NotificationCard({ item }: { item: Notification }) {
  switch (item.kind) {
    case 'draft':
      return <DraftNotificationCard item={item} />;
    case 'call':
      return <CallNotificationCard item={item} />;
    case 'plugin':
      return <PluginNotificationCard item={item} />;
    case 'sample':
      return <SampleNotificationCard item={item} />;
    case 'saved':
      return <SavedNotificationCard item={item} />;
  }
}
