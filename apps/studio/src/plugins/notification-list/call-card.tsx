import { Button } from '@texivora/button-ui-plugin';
import { screenAddress } from '@texivora/tabs-plugin';
import { AgentIcon } from '../../routes/_studio/-components/agent-icon';
import type { CallNotification } from '../../routes/_studio/-utils/notifications';
import { NotificationPlace } from './place';

/** What an agent wants to do, until someone accepts or discards it. */
export function CallNotificationCard({ item }: { item: CallNotification }) {
  const { projectId, screen, name, agent } = item;
  const title = `${agent} waits for you`;

  return (
    <li
      aria-label={title}
      className='my-2 grid gap-2 rounded-lg border border-info/30 bg-info-muted p-3 text-xs'
    >
      <div className='flex items-center gap-2 text-info'>
        <AgentIcon agent={agent} />
        <span className='min-w-0 flex-1 truncate text-sm font-medium'>
          {title}
        </span>
      </div>
      <NotificationPlace item={item}>
        <span className='truncate'>{name}</span>
      </NotificationPlace>
      <div className='flex justify-end'>
        <Button
          size='small'
          label='Review'
          href={screenAddress({ projectId, screen })}
        />
      </div>
    </li>
  );
}
