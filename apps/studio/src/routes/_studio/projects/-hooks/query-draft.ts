import { useCallback, useSyncExternalStore } from 'react';

const listeners = new Set<() => void>();

function draftKey(projectId: string) {
  return `texivora:query-draft:${projectId}`;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener('storage', listener);

  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

function subscribeToNothing() {
  return () => {};
}

/**
 * The query being tried on a project, kept in this browser until queries
 * are saved with variables. It survives a reload and is shared by tabs.
 * The draft is read once the page runs in the browser: while it hydrates
 * from the server, which has no drafts, the query is empty and not loaded.
 */
export function useQueryDraft(projectId: string) {
  const key = draftKey(projectId);
  const sql = useSyncExternalStore(
    subscribe,
    () => window.localStorage.getItem(key) ?? '',
    () => '',
  );
  const setSql = useCallback(
    (next: string) => {
      window.localStorage.setItem(key, next);

      for (const listener of listeners) {
        listener();
      }
    },
    [key],
  );
  const loaded = useSyncExternalStore(
    subscribeToNothing,
    () => true,
    () => false,
  );

  return [sql, setSql, loaded] as const;
}
