import { Link } from '@tanstack/react-router';
import { Button } from '@texivora/button-ui-plugin';
import { Progress } from '@texivora/ui/components/progress';
import { Puzzle } from 'lucide-react';
import type { PluginNotification } from '../../routes/_studio/-hooks/plugin-installs';
import { ClearNotification } from './clear';
import { NotificationPlace } from './place';
import { NotificationStatus } from './status';

/** A plugin being installed, or why it could not be. */
export function PluginNotificationCard({ item }: { item: PluginNotification }) {
  const { plugin, pluginId, projectId, status, percent, message, cancel } =
    item;
  const running = status === 'running';
  const title = running ? `Installing ${plugin}` : `${plugin} not installed`;

  return (
    <li aria-label={title} className='grid gap-2 py-3 text-xs'>
      <div className='flex items-center gap-2'>
        <NotificationStatus state={status} />
        <span className='min-w-0 flex-1 truncate text-sm font-medium'>
          {title}
        </span>
        {running && cancel && (
          <Button
            isIconOnly
            look='ghost'
            size='tiny'
            icon='x'
            label='Cancel'
            onPress={cancel}
          />
        )}
        {!running && <ClearNotification item={item} />}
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
      {running ? (
        <Progress value={percent} aria-label={title} />
      ) : (
        <p className='text-muted-foreground'>
          {message} Open the plugin to try again.
        </p>
      )}
    </li>
  );
}
