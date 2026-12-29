import { Link } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { PopoverClose } from '@texivora/ui/components/popover';
import { savedLink, savedTitle } from '../../-utils/agent-saves';
import type { SavedNotification } from '../../-utils/notifications';
import { AgentIcon } from '../agent-icon';
import { SavedDetails } from '../agent-saves/details';
import { ClearNotification } from './clear-notification';
import { NotificationPlace } from './notification-place';

/** What an agent saved by itself, until the person clears it. */
export function SavedNotificationCard({ item }: { item: SavedNotification }) {
  const title = savedTitle(item);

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
        <PopoverClose asChild>
          <Button size='sm' variant='outline' asChild>
            <Link {...savedLink(item)}>Open</Link>
          </Button>
        </PopoverClose>
      </div>
    </li>
  );
}
