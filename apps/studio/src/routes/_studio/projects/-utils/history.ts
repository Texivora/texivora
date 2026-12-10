import type { PageDocument } from '@texivora/kernel';

/** Earlier and undone versions of a page, newest last. */
export type PageHistory = { past: PageDocument[]; future: PageDocument[] };

/** How many versions of a page undo can step back through. */
const limit = 100;

export const emptyHistory: PageHistory = { past: [], future: [] };

/**
 * Records the version a change replaces. A new change clears what was
 * undone, as in every editor.
 */
export function recordChange(history: PageHistory, previous: PageDocument) {
  return { past: [...history.past, previous].slice(-limit), future: [] };
}

/** Steps back one version, or returns undefined with nothing to undo. */
export function undoChange(history: PageHistory, current: PageDocument) {
  const previous = history.past.at(-1);

  if (!previous) {
    return undefined;
  }

  return {
    document: previous,
    history: {
      past: history.past.slice(0, -1),
      future: [...history.future, current],
    },
  };
}

/** Steps forward to the last undone version, or returns undefined. */
export function redoChange(history: PageHistory, current: PageDocument) {
  const next = history.future.at(-1);

  if (!next) {
    return undefined;
  }

  return {
    document: next,
    history: {
      past: [...history.past, current],
      future: history.future.slice(0, -1),
    },
  };
}
