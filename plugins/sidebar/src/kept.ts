import { useCallback, useMemo, useSyncExternalStore } from 'react';
import { z } from 'zod';

const changed = 'texivora:sidebar';
const keptSchema = z.array(z.string());

function read(key: string) {
  try {
    return localStorage.getItem(key) ?? '[]';
  } catch {
    // Without storage, everything is as it started.
    return '[]';
  }
}

function parse(text: string): readonly string[] {
  try {
    return keptSchema.parse(JSON.parse(text));
  } catch {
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

/** Some names that this browser remembers, for every sidebar that it shows. */
function useKept(name: string) {
  const key = `texivora:sidebar:${name}`;
  const text = useSyncExternalStore(
    subscribe,
    () => read(key),
    () => '[]',
  );
  const names = useMemo(() => parse(text), [text]);
  const keep = useCallback(
    (next: readonly string[]) => {
      try {
        localStorage.setItem(key, JSON.stringify(next));
      } catch {
        // It stays as it is.
      }

      window.dispatchEvent(new Event(changed));
    },
    [key],
  );

  return [names, keep] as const;
}

/** Whether someone folded a group away. */
export function useFolded(group: string) {
  const [folded, keep] = useKept('folded');
  const isFolded = folded.includes(group);

  return [
    isFolded,
    () =>
      keep(
        isFolded ? folded.filter((name) => name !== group) : [...folded, group],
      ),
  ] as const;
}

type Entry = { id: string; value: { label: string } };

/**
 * The entries of a placeholder in the order that someone gave them. The others
 * come after those, by their labels.
 */
export function useArranged<Listed extends Entry>(
  placeholder: string,
  entries: readonly Listed[],
) {
  const [order, keep] = useKept(`order:${placeholder}`);
  const placeOf = ({ id }: Entry) =>
    order.includes(id) ? order.indexOf(id) : order.length;

  return [
    entries.toSorted(
      (one, other) =>
        placeOf(one) - placeOf(other) ||
        one.value.label.localeCompare(other.value.label),
    ),
    (ids: readonly string[]) => {
      // One whose plugin is not here now keeps its place for when it is back.
      const next = [...ids];
      const kept = order.map((id) =>
        ids.includes(id) ? (next.shift() ?? id) : id,
      );

      keep([...kept, ...next]);
    },
  ] as const;
}
