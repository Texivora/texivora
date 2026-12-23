import { createPageDocument } from '@texivora/kernel';
import { describe, expect, it } from 'vite-plus/test';
import {
  emptyHistory,
  type HistoryStep,
  joinChange,
  recordChange,
  travelHistory,
} from '../src/routes/_studio/projects/-utils/history';

function pageStep(): HistoryStep {
  return { page: { document: createPageDocument(), props: [] } };
}

function componentStep(): HistoryStep {
  return {
    component: { id: 'card', design: createPageDocument(), props: [] },
  };
}

describe('page history', () => {
  it('undoes and redoes page and component changes in the order made', () => {
    const [moved, valued, now] = [componentStep(), pageStep(), pageStep()];
    const after = componentStep();
    const history = recordChange(recordChange(emptyHistory, moved), valued);
    const first = travelHistory(history, 'undo', () => now)!;
    const second = travelHistory(first.history, 'undo', () => after)!;

    expect(first.step).toBe(valued);
    expect(second.step).toBe(moved);
    expect(travelHistory(second.history, 'undo', () => now)).toBeUndefined();

    const again = travelHistory(second.history, 'redo', () => moved)!;

    expect(again.step).toBe(after);
    expect(travelHistory(again.history, 'redo', () => valued)!.step).toBe(now);
  });

  it('undoes a change to a component and its page as one', () => {
    const [component, page] = [componentStep(), pageStep()];
    const history = joinChange(recordChange(emptyHistory, component), page);

    expect(history.past).toEqual([{ ...component, ...page }]);
  });

  it('forgets undone changes after a new change', () => {
    const undone = travelHistory(
      recordChange(emptyHistory, pageStep()),
      'undo',
      pageStep,
    )!;

    expect(recordChange(undone.history, pageStep()).future).toEqual([]);
  });
});
