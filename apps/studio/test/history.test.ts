import { createPageDocument } from '@texivora/kernel';
import { describe, expect, it } from 'vite-plus/test';
import {
  emptyHistory,
  recordChange,
  redoChange,
  undoChange,
} from '../src/routes/_studio/projects/-utils/history';

describe('page history', () => {
  const first = createPageDocument();
  const second = { ...first, nodes: [...first.nodes] };
  const third = { ...first, nodes: [...first.nodes] };

  it('undoes and redoes changes in order', () => {
    const history = recordChange(recordChange(emptyHistory, first), second);
    const undone = undoChange(history, third)!;

    expect(undone.document).toBe(second);
    const again = undoChange(undone.history, undone.document)!;
    expect(again.document).toBe(first);
    expect(undoChange(again.history, again.document)).toBeUndefined();

    const redone = redoChange(again.history, again.document)!;
    expect(redone.document).toBe(second);
    expect(redoChange(redone.history, redone.document)!.document).toBe(third);
  });

  it('forgets undone changes after a new change', () => {
    const undone = undoChange(recordChange(emptyHistory, first), second)!;
    const changed = recordChange(undone.history, undone.document);

    expect(redoChange(changed, third)).toBeUndefined();
  });
});
