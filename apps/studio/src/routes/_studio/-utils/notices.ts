import type { Notice } from '@texivora/core-plugin';
import { type ReactNode, useSyncExternalStore } from 'react';
import { onAccountCleared } from '../../../lib/account';

type KeptNotice = Notice & {
  content?: ReactNode;
  onClose?: (() => void) | undefined;
};

const none: readonly KeptNotice[] = [];
const listeners = new Set<() => void>();
let kept = none;

function keep(notices: readonly KeptNotice[]) {
  kept = notices;

  for (const listener of listeners) {
    listener();
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);

  return () => void listeners.delete(listener);
}

// They can say what someone else may not see.
onAccountCleared(() => keep(none));

/** Another one with the same ID takes its place. */
export function addNotice({
  id = crypto.randomUUID(),
  content,
  ...notice
}: Omit<KeptNotice, 'id' | 'hasContent'> & { id?: string | undefined }) {
  const added = { ...notice, id, content, hasContent: content !== undefined };

  keep(
    kept.some((other) => other.id === id)
      ? kept.map((other) => (other.id === id ? added : other))
      : [...kept, added],
  );
}

export function removeNotice(id: string) {
  if (kept.some((notice) => notice.id === id)) {
    keep(kept.filter((notice) => notice.id !== id));
  }
}

/** Removes it because someone closed it, or because its time was over. */
export function closeNotice(id: string) {
  const notice = kept.find((other) => other.id === id);
  removeNotice(id);
  notice?.onClose?.();
}

/** Those that show now, oldest first. */
export function useNotices() {
  return useSyncExternalStore(
    subscribe,
    () => kept,
    () => none,
  );
}
