import { useDebouncer } from '@tanstack/react-pacer';
import type { Query } from '@texivora/queries';
import { useRef } from 'react';
import { useSaveVariables } from '../../../-hooks/variables';

/**
 * Saves the queries that lists on the page change, shortly after they pause.
 * They belong to variables, so they are saved apart from the page.
 */
export function useListQueries() {
  const saveVariables = useSaveVariables();
  const waiting = useRef(
    new Map<string, { query: Query; onSaved: () => void }>(),
  );
  const running = useRef<Promise<unknown> | undefined>(undefined);
  const debouncer = useDebouncer(
    () => {
      void start()?.catch(() => undefined);
    },
    { wait: 400, onUnmount: (debouncer) => debouncer.flush() },
  );

  async function persist() {
    while (waiting.current.size > 0) {
      const changes = new Map(waiting.current);
      waiting.current.clear();

      try {
        await saveVariables.mutateAsync((current) => ({
          ...current,
          variables: current.variables.map((item) => {
            const update = changes.get(item.id);

            return update && item.source.type === 'query'
              ? {
                  ...item,
                  source: {
                    ...item.source,
                    query: JSON.parse(JSON.stringify(update.query)),
                  },
                }
              : item;
          }),
        }));
      } catch (cause) {
        for (const [id, change] of changes) {
          if (!waiting.current.has(id)) {
            waiting.current.set(id, change);
          }
        }

        throw cause;
      }

      for (const change of changes.values()) {
        change.onSaved();
      }
    }
  }

  function start() {
    if (!running.current && waiting.current.size > 0) {
      running.current = persist().finally(() => {
        running.current = undefined;
      });
    }

    return running.current;
  }

  function queue(id: string, query: Query, onSaved: () => void) {
    waiting.current.set(id, { query, onSaved });
    debouncer.maybeExecute();
  }

  /** Saves everything now. Throws when it cannot. */
  async function flush() {
    debouncer.cancel();
    await start();
  }

  return { queue, flush };
}
