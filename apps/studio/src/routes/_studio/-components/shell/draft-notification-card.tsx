import { Link } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { PopoverClose } from '@texivora/ui/components/popover';
import { Spinner } from '@texivora/ui/components/spinner';
import { Sparkles } from 'lucide-react';
import { draftLink, draftTitle } from '../../-utils/agent-drafts';
import type { DraftNotification } from '../../-utils/notifications';
import { DiscardDraft } from '../agent-drafts/discard';
import { DraftSummary } from '../agent-drafts/summary';
import { NotificationPlace } from './notification-place';

/** What an agent made, until the person accepts or discards it. */
export function DraftNotificationCard({ item }: { item: DraftNotification }) {
  const title = draftTitle(item);

  return (
    <li
      aria-label={title}
      className='my-2 grid gap-2 rounded-lg border border-info/30 bg-info-muted p-3 text-xs'
    >
      <div className='flex items-center gap-2 text-info'>
        {item.working ? <Spinner /> : <Sparkles className='size-4 shrink-0' />}
        <span className='min-w-0 flex-1 truncate text-sm font-medium'>
          {title}
        </span>
      </div>
      <NotificationPlace item={item}>
        <span className='truncate'>{item.name ?? 'Theme'}</span>
      </NotificationPlace>
      <DraftSummary draft={item} />
      <div className='flex justify-end gap-2'>
        <DiscardDraft draft={item} />
        <PopoverClose asChild>
          <Button size='sm' asChild>
            <Link {...draftLink(item)}>Review</Link>
          </Button>
        </PopoverClose>
      </div>
    </li>
  );
}
