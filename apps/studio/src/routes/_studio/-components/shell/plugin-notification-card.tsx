import { Link } from '@tanstack/react-router';
import { Progress } from '@texivora/ui/components/progress';
import { Puzzle } from 'lucide-react';
import type { PluginNotification } from '../../-utils/notifications';
import { installProgress } from '../../projects/-utils/plugins';
import { ClearNotification } from './clear-notification';
import { NotificationPlace } from './notification-place';
import { NotificationStatus } from './notification-status';

function installTitle({ plugin, status }: PluginNotification) {
  switch (status) {
    case 'running':
      return `Installing ${plugin}`;
    case 'completed':
      return `${plugin} installed`;
    case 'failed':
      return `${plugin} not installed`;
  }
}

/** A plugin being installed, or how that ended. */
export function PluginNotificationCard({ item }: { item: PluginNotification }) {
  const { plugin, pluginId, projectId, status } = item;
  const title = installTitle(item);

  return (
    <li aria-label={title} className='grid gap-2 py-3 text-xs'>
      <div className='flex items-center gap-2'>
        <NotificationStatus state={status} />
        <span className='min-w-0 flex-1 truncate text-sm font-medium'>
          {title}
        </span>
        {status !== 'running' && <ClearNotification item={item} />}
      </div>
      <NotificationPlace item={item}>
        <Link
          to='/projects/$projectId/plugins/$pluginId'
          params={{ projectId, pluginId }}
          className='flex min-w-0 items-center gap-1.5 hover:text-foreground'
        >
          <Puzzle className='size-3.5 shrink-0' />
          <span className='truncate'>{plugin}</span>
          <span className='sr-only'>Open plugin</span>
        </Link>
      </NotificationPlace>
      {status === 'running' && (
        <Progress
          value={installProgress(item)}
          aria-label={`Installing ${plugin}`}
        />
      )}
      {status === 'failed' && (
        <p className='text-muted-foreground'>
          Nothing was added to the project. Open the plugin to try again.
        </p>
      )}
    </li>
  );
}
