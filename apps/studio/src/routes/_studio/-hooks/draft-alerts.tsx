import { useQueryClient } from '@tanstack/react-query';
import { Link, useLocation } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { useCallback, useEffect, useRef } from 'react';
import { DiscardDraft } from '../-components/agent-drafts/discard';
import { DraftSummary } from '../-components/agent-drafts/summary';
import { draftLink, draftTitle } from '../-utils/agent-drafts';
import type { DraftNotification } from '../-utils/notifications';
import { notify } from '../-utils/notify';
import { appDraftsQueryOptions } from '../projects/-utils/app-drafts';

/**
 * Tells the person when an agent made something while they are in Studio. The
 * alert stays, and follows what the agent does, until they close it or open
 * the draft. What was there before is only in the notifications. Returns how
 * to close every alert.
 */
export function useDraftAlerts(drafts: DraftNotification[]) {
  const client = useQueryClient();
  const href = useLocation({ select: (location) => location.href });
  // The last change of each draft this knows of.
  const known = useRef<Map<string, number>>(undefined);
  const alerted = useRef(new Set<string>());

  useEffect(() => {
    const before = known.current;
    known.current = new Map(drafts.map(({ id, updatedAt }) => [id, updatedAt]));

    for (const id of alerted.current) {
      if (href.includes(id) || !known.current.has(id)) {
        alerted.current.delete(id);
        notify.dismiss(id);
      }
    }

    if (!before) {
      return;
    }

    for (const draft of drafts) {
      const { id, projectId, change, updatedAt } = draft;

      if (change !== 'theme' && before.get(id) !== updatedAt) {
        void client.invalidateQueries({
          ...appDraftsQueryOptions(projectId),
          exact: true,
        });
      }

      const waitedFor =
        change === 'theme' &&
        client.getQueryState(['latest-theme-proposal', projectId]);

      if (!before.has(id) && !href.includes(id) && !waitedFor) {
        alerted.current.add(id);
      }

      if (alerted.current.has(id)) {
        notify.news(id, draftTitle(draft), {
          content: (
            <div className='mt-1 grid gap-2 text-foreground'>
              In {draft.project}
              <DraftSummary draft={draft} />
              <div className='flex justify-end gap-2'>
                <DiscardDraft draft={draft} />
                <Button size='sm' asChild>
                  <Link {...draftLink(draft)}>Review</Link>
                </Button>
              </div>
            </div>
          ),
          onClose: () => alerted.current.delete(id),
        });
      }
    }
  }, [client, drafts, href]);

  return useCallback(() => {
    for (const id of alerted.current) {
      notify.dismiss(id);
    }

    alerted.current.clear();
  }, []);
}
