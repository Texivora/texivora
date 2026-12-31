import { useRef, useState } from 'react';
import {
  emptyHistory,
  type HistoryStep,
  joinChange,
  type PageHistory,
  pageHistory,
  recordChange,
  setPageHistory,
  travelHistory,
} from '../../../-utils/history';

/** Changes to one thing this close together undo as one step. */
const burst = 500;

/** The undo history of an open page, kept while its tab is open. */
export function useEditHistory(key: string) {
  const [history, setLocalHistory] = useState(() => pageHistory(key));
  const lastChange = useRef({ at: 0, target: '' });

  function set(next: PageHistory) {
    setLocalHistory(next);
    setPageHistory(key, next);
  }

  /**
   * Records what a change replaces. Changes to one thing that follow each
   * other closely, such as typing a number, undo as one step.
   */
  function record(target: string, replaced: HistoryStep) {
    const now = Date.now();
    const last = lastChange.current;

    if (now - last.at > burst || last.target !== target) {
      set(recordChange(pageHistory(key), replaced));
    }

    lastChange.current = { at: now, target };
  }

  /** The next change is a step of its own, however soon it comes. */
  function endStep() {
    lastChange.current = { at: 0, target: '' };
  }

  /** Adds what else the last change replaced, so both undo together. */
  function join(replaced: HistoryStep) {
    set(joinChange(pageHistory(key), replaced));
  }

  /** Steps through changes, returning what to show, or undefined at the end. */
  function travel(
    direction: 'undo' | 'redo',
    versionNow: (step: HistoryStep) => HistoryStep,
  ) {
    const result = travelHistory(pageHistory(key), direction, versionNow);

    if (!result) {
      return undefined;
    }

    endStep();
    set(result.history);

    return result.step;
  }

  return {
    canUndo: history.past.length > 0,
    canRedo: history.future.length > 0,
    record,
    endStep,
    join,
    travel,
    clear: () => set(emptyHistory),
  };
}

export type EditHistory = ReturnType<typeof useEditHistory>;
