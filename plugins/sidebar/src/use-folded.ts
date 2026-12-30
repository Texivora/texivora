import { useCallback, useSyncExternalStore } from 'react';

const key = 'texivora:sidebar:folded';
const changed = 'texivora:sidebar';

function readFolded(): readonly string[] {
  try {
    const kept: unknown = JSON.parse(localStorage.getItem(key) ?? '[]');

    return Array.isArray(kept) ? kept.map(String) : [];
  } catch {
    // Without storage, everything starts open.
    return [];
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener(changed, onChange);
  window.addEventListener('storage', onChange);

  return () => {
    window.removeEventListener(changed, onChange);
    window.removeEventListener('storage', onChange);
  };
}

/** Whether someone folded a group away, which this browser remembers. */
export function useFolded(group: string) {
  const isFolded = useSyncExternalStore(
    subscribe,
    () => readFolded().includes(group),
    () => false,
  );
  const toggle = useCallback(() => {
    const folded = readFolded();

    try {
      localStorage.setItem(
        key,
        JSON.stringify(
          folded.includes(group)
            ? folded.filter((name) => name !== group)
            : [...folded, group],
        ),
      );
    } catch {
      // It stays as it is.
    }

    window.dispatchEvent(new Event(changed));
  }, [group]);

  return [isFolded, toggle] as const;
}
