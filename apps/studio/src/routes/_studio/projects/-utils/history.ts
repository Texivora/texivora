import type { Component, ComponentProp, PageDocument } from '@texivora/kernel';
import { onAccountCleared } from '../../../../lib/account';

/** A page as it was, or a component's main design with its props. */
export type PageVersion = { document: PageDocument; props: ComponentProp[] };

/** A component edited through its copies, as it was. */
export type ComponentVersion = Pick<Component, 'id' | 'design' | 'props'>;

/** What one change replaced: the page, a component on it, or both. */
export type HistoryStep = {
  page?: PageVersion | undefined;
  component?: ComponentVersion | undefined;
};

/** Earlier and undone versions in the order they were made, newest last. */
export type PageHistory = { past: HistoryStep[]; future: HistoryStep[] };

/** How many changes undo can step back through. */
const limit = 100;

export const emptyHistory: PageHistory = { past: [], future: [] };

/**
 * Records what a change replaces. A new change clears what was undone, as in
 * every editor.
 */
export function recordChange(
  history: PageHistory,
  replaced: HistoryStep,
): PageHistory {
  return { past: [...history.past, replaced].slice(-limit), future: [] };
}

/** Adds what else the last change replaced, so both undo together. */
export function joinChange(
  history: PageHistory,
  replaced: HistoryStep,
): PageHistory {
  const last = history.past.at(-1);

  return last
    ? {
        past: [...history.past.slice(0, -1), { ...replaced, ...last }],
        future: [],
      }
    : recordChange(history, replaced);
}

/**
 * Steps back or forward one change, or returns undefined with none left.
 * `versionNow` gives the same parts as they are now, to step the other way.
 */
export function travelHistory(
  history: PageHistory,
  direction: 'undo' | 'redo',
  versionNow: (step: HistoryStep) => HistoryStep,
): { step: HistoryStep; history: PageHistory } | undefined {
  const [from, to] =
    direction === 'undo'
      ? [history.past, history.future]
      : [history.future, history.past];
  const step = from.at(-1);

  if (!step) {
    return undefined;
  }

  const left = from.slice(0, -1);
  const added = [...to, versionNow(step)];

  return {
    step,
    history:
      direction === 'undo'
        ? { past: left, future: added }
        : { past: added, future: left },
  };
}

// Each open page's history, by `project/page`, so it outlives switching
// between pages and canvases. It is kept in memory only.
const histories = new Map<string, PageHistory>();

onAccountCleared(() => histories.clear());

/** The history of an open page. */
export function pageHistory(key: string) {
  return histories.get(key) ?? emptyHistory;
}

/** Keeps the history of an open page for when it is shown again. */
export function setPageHistory(key: string, history: PageHistory) {
  histories.set(key, history);
}

/** Forgets the histories of a project's pages, as closing its tab does. */
export function forgetPageHistories(projectId?: string) {
  for (const key of histories.keys()) {
    if (!projectId || key.startsWith(`${projectId}/`)) {
      histories.delete(key);
    }
  }
}
