import { Link, useNavigate, useRouter } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@texivora/ui/components/context-menu';
import { Spinner } from '@texivora/ui/components/spinner';
import { cn } from '@texivora/ui/lib/utils';
import {
  Check,
  CircleDot,
  Eye,
  SquareArrowOutUpRight,
  Trash2,
  X,
} from 'lucide-react';
import { useRef, useState } from 'react';
import { DiscardDraftDialog } from '../../../-components/agent-drafts/discard';
import { AgentIcon } from '../../../-components/agent-icon';
import { NewTabLink } from '../../../-components/tabs/new-tab-link';
import { draftLink, useProjectDrafts } from '../../../-utils/agent-drafts';
import { ago } from '../../../-utils/format';
import type { DraftNotification } from '../../../-utils/notifications';
import { useIsDraftOpen } from '../../-hooks/accept-draft';
import { useExplorerSearch } from '../explorer';
import { AcceptDraft } from './accept';

/**
 * What agents made that the person has not decided on yet, above everything
 * the project has. Each says who works on it and whether they still do.
 */
export function DraftInbox({ projectId }: { projectId: string }) {
  const query = useExplorerSearch();
  const drafts = useProjectDrafts(projectId).filter((draft) =>
    `${inboxTitle(draft)} ${draft.agent}`.toLocaleLowerCase().includes(query),
  );

  if (drafts.length === 0) {
    return null;
  }

  return (
    <nav aria-label='Drafts' className='mb-3 shrink-0'>
      <ul className='grid max-h-60 grid-cols-1 gap-1.5 overflow-y-auto'>
        {drafts.map((draft) => (
          <InboxDraft key={draft.id} draft={draft} />
        ))}
      </ul>
    </nav>
  );
}

/** What a draft is, without who made it. */
function inboxTitle({ change, name }: DraftNotification) {
  switch (change) {
    case 'theme':
      return 'Theme changes';
    case 'edits':
      return `Changes to ${name}`;
    default:
      return `New app: ${name}`;
  }
}

function InboxDraft({ draft }: { draft: DraftNotification }) {
  const { projectId, change, agent, working, updatedAt } = draft;
  const router = useRouter();
  const navigate = useNavigate();
  const isOpen = useIsDraftOpen(draft.id);
  const card = useRef<HTMLAnchorElement>(null);
  const [deciding, setDeciding] = useState<'accept' | 'discard'>();
  const title = inboxTitle(draft);
  const link = draftLink(draft);

  function accept() {
    // The Theme page accepts a theme, as it can have unsaved edits to it.
    if (change === 'theme') {
      void navigate(link);
    } else {
      setDeciding('accept');
    }
  }

  function closeDialog(open: boolean) {
    if (!open) {
      setDeciding(undefined);
    }
  }

  /** The menu that a dialog opened from is gone by the time it closes. */
  function focusCard(event: Event) {
    event.preventDefault();
    card.current?.focus();
  }

  function leaveDraft() {
    if (isOpen) {
      void navigate({
        to: '/projects/$projectId',
        params: { projectId },
        replace: true,
      });
    }
  }

  return (
    <li className='group/draft relative'>
      <ContextMenu>
        <ContextMenuTrigger asChild>
          <Button
            variant='outline'
            className={cn(
              'h-auto w-full flex-col items-stretch gap-1 px-2.5 py-2 text-left',
              !working && 'border-info/30 bg-info-muted hover:bg-info-muted/70',
            )}
            asChild
          >
            <Link
              {...link}
              ref={card}
              title={`${title} (${statusLabel(working)})`}
              activeProps={{ className: 'border-info/60' }}
            >
              <span className='flex items-center gap-2'>
                <span className='min-w-0 flex-1 truncate'>{title}</span>
                <InboxStatus working={working} />
              </span>
              <span className='flex items-center gap-1.5 text-xs font-normal text-muted-foreground'>
                <AgentIcon agent={agent} className='size-3.5' />
                <span className='truncate'>{agent}</span>
                <span className='ml-auto shrink-0'>{ago(updatedAt)}</span>
              </span>
            </Link>
          </Button>
        </ContextMenuTrigger>
        <ContextMenuContent>
          <ContextMenuItem asChild className='cursor-pointer'>
            <Link {...link}>
              <Eye />
              Review
            </Link>
          </ContextMenuItem>
          <ContextMenuItem asChild className='cursor-pointer'>
            <NewTabLink href={router.buildLocation(link).href}>
              <SquareArrowOutUpRight />
              Open in new tab
            </NewTabLink>
          </ContextMenuItem>
          <ContextMenuSeparator />
          <ContextMenuItem className='cursor-pointer' onSelect={accept}>
            <Check />
            Accept
          </ContextMenuItem>
          <ContextMenuItem
            variant='destructive'
            className='cursor-pointer'
            onSelect={() => setDeciding('discard')}
          >
            <Trash2 />
            Discard
          </ContextMenuItem>
        </ContextMenuContent>
      </ContextMenu>
      {/* In the place of the status, or beside it without a pointer to hover. */}
      <div className='absolute top-1.5 right-2 flex gap-0.5 opacity-0 group-focus-within/draft:opacity-100 group-hover/draft:opacity-100 pointer-coarse:opacity-100'>
        <Button
          type='button'
          variant='ghost'
          size='icon-xs'
          aria-label={`Accept ${title}`}
          title='Accept'
          className='hover:text-success'
          onClick={accept}
        >
          <Check />
        </Button>
        <Button
          type='button'
          variant='ghost'
          size='icon-xs'
          aria-label={`Discard ${title}`}
          title='Discard'
          className='hover:text-destructive'
          onClick={() => setDeciding('discard')}
        >
          <X />
        </Button>
      </div>
      <AcceptDraft
        draft={draft}
        open={deciding === 'accept'}
        onOpenChange={closeDialog}
        onCloseAutoFocus={focusCard}
      />
      <DiscardDraftDialog
        draft={draft}
        open={deciding === 'discard'}
        onOpenChange={closeDialog}
        onCloseAutoFocus={focusCard}
        onDiscarded={leaveDraft}
      />
    </li>
  );
}

function statusLabel(working: boolean) {
  return working ? 'Working' : 'To review';
}

/** Whether the agent is still at it, or waits for the person. */
function InboxStatus({ working }: { working: boolean }) {
  return (
    <span
      role='img'
      aria-label={statusLabel(working)}
      className={cn(
        // As wide as the actions while those are there, so the title ends
        // before them.
        'flex shrink-0 justify-end pointer-coarse:pr-14 pointer-fine:group-focus-within/draft:invisible pointer-fine:group-focus-within/draft:w-13 pointer-fine:group-hover/draft:invisible pointer-fine:group-hover/draft:w-13',
        working ? 'text-muted-foreground' : 'text-info',
      )}
    >
      {working ? <Spinner /> : <CircleDot />}
    </span>
  );
}
