import { useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { useEffect, useRef } from 'react';
import { SavedDetails } from '../-components/agent-saves/details';
import { refreshSaved, savedLink, savedTitle } from '../-utils/agent-saves';
import type { SavedNotification } from '../-utils/notifications';
import { notify } from '../-utils/notify';

/**
 * Tells the person when an agent saved something while they are in Studio, and
 * shows it as it is now. What was there before is only in the notifications.
 * Returns how to close every alert.
 */
export function useSaveAlerts(saves: SavedNotification[]) {
  const client = useQueryClient();
  // When the newest one so far was saved. Older ones can come into the list
  // again as others are cleared, and are no news.
  const newest = useRef<number>(undefined);
  const alerted = useRef(new Set<string>());

  useEffect(() => {
    const before = newest.current;
    newest.current = Math.max(
      before ?? 0,
      ...saves.map(({ createdAt }) => createdAt),
    );

    for (const id of alerted.current) {
      if (!saves.some((save) => save.id === id)) {
        alerted.current.delete(id);
        notify.dismiss(id);
      }
    }

    if (before === undefined) {
      return;
    }

    for (const save of saves) {
      if (save.createdAt > before) {
        alerted.current.add(save.id);
        void refreshSaved(save, client);
        notify.done(
          save.id,
          savedTitle(save),
          <div className='mt-1 grid gap-2 text-foreground'>
            In {save.project}
            <SavedDetails save={save} />
            <div className='flex justify-end'>
              <Button size='sm' variant='outline' asChild>
                <Link {...savedLink(save)}>Open</Link>
              </Button>
            </div>
          </div>,
        );
      }
    }
  }, [client, saves]);

  return () => {
    for (const id of alerted.current) {
      notify.dismiss(id);
    }

    alerted.current.clear();
  };
}
