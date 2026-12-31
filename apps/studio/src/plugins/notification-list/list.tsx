import { getRouteApi } from '@tanstack/react-router';
import { Heading } from '@texivora/base-ui-plugin';
import { Button } from '@texivora/button-ui-plugin';
import { Popover } from '@texivora/popover-ui-plugin';
import { useMemo } from 'react';
import { useClearNotification } from '../../routes/_studio/-hooks/clear-notification';
import { useDraftAlerts } from '../../routes/_studio/-hooks/draft-alerts';
import { useSaveAlerts } from '../../routes/_studio/-hooks/save-alerts';
import {
  isUnfinished,
  type Notification,
  useNotifications,
} from '../../routes/_studio/-utils/notifications';
import { Bell } from './bell';
import { DraftNotificationCard } from './draft-card';
import { NotificationFilters } from './filters';
import { PluginNotificationCard } from './plugin-card';
import { SampleNotificationCard } from './sample-card';
import { SavedNotificationCard } from './saved-card';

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
      label='Notifications'
      align='end'
      css={{
        root: 'width: 25rem; max-width: calc(100vw - 2rem); gap: 0; padding: 0.5rem 1rem;',
      }}
      // The list shows the same, and the alerts would cover it.
      onOpen={() => {
        closeDraftAlerts();
        closeSaveAlerts();
      }}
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
    case 'plugin':
      return <PluginNotificationCard item={item} />;
    case 'sample':
      return <SampleNotificationCard item={item} />;
    case 'saved':
      return <SavedNotificationCard item={item} />;
  }
}
