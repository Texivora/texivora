import { useRouter } from '@tanstack/react-router';
import { Button } from '@texivora/button-ui-plugin';
import { AgentIcon } from '../../routes/_studio/-components/agent-icon';
import { SavedDetails } from '../../routes/_studio/-components/agent-saves/details';
import { savedLink, savedTitle } from '../../routes/_studio/-utils/agent-saves';
import type { SavedNotification } from '../../routes/_studio/-utils/notifications';
import { ClearNotification } from './clear';
import { NotificationPlace } from './place';

/** What an agent saved by itself, until the person clears it. */
export function SavedNotificationCard({ item }: { item: SavedNotification }) {
  const title = savedTitle(item);
  const { href } = useRouter().buildLocation(savedLink(item));

  return (
    <li
      aria-label={title}
      className='my-2 grid gap-2 rounded-lg border border-success/30 bg-success-muted p-3 text-xs'
    >
      <div className='flex items-center gap-2 text-success'>
        <AgentIcon agent={item.agent} />
        <span className='min-w-0 flex-1 truncate text-sm font-medium'>
          {title}
        </span>
        <ClearNotification item={item} />
      </div>
      <NotificationPlace item={item}>
        <span className='truncate'>{item.name ?? 'Theme'}</span>
      </NotificationPlace>
      <SavedDetails save={item} />
      <div className='flex justify-end'>
        <Button size='small' look='outline' label='Open' href={href} />
      </div>
    </li>
  );
}
