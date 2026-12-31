import { useRouter } from '@tanstack/react-router';
import { Button } from '@texivora/button-ui-plugin';
import { Spinner } from '@texivora/ui/components/spinner';
import { DiscardDraft } from '../../routes/_studio/-components/agent-drafts/discard';
import { DraftSummary } from '../../routes/_studio/-components/agent-drafts/summary';
import { AgentIcon } from '../../routes/_studio/-components/agent-icon';
import {
  draftLink,
  draftTitle,
} from '../../routes/_studio/-utils/agent-drafts';
import type { DraftNotification } from '../../routes/_studio/-utils/notifications';
import { NotificationPlace } from './place';

/** What an agent made, until the person accepts or discards it. */
export function DraftNotificationCard({ item }: { item: DraftNotification }) {
  const title = draftTitle(item);
  const { href } = useRouter().buildLocation(draftLink(item));

  return (
    <li
      aria-label={title}
      className='my-2 grid gap-2 rounded-lg border border-info/30 bg-info-muted p-3 text-xs'
    >
      <div className='flex items-center gap-2 text-info'>
        {item.working ? <Spinner /> : <AgentIcon agent={item.agent} />}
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
        <Button size='small' label='Review' href={href} />
      </div>
    </li>
  );
}
