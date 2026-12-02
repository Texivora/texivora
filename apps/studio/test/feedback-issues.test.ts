import { describe, expect, it } from 'vite-plus/test';
import {
  KEEP_FOR_LATER,
  listFeedbackItems,
  listIssueNumbers,
  selectIssuePages,
} from '../src/routes/_studio/-feedback/lib/issues';
import { removeSentFeedback } from '../src/routes/_studio/-feedback/lib/sent';

const annotation = {
  id: 'pin',
  selector: 'body',
  label: 'body',
  note: 'Pinned',
  createdAt: 1,
  updatedAt: 1,
};
const page = {
  path: '/applications',
  notes: 'Notes',
  annotations: [annotation],
  updatedAt: 1,
};
const pages = { [page.path]: page };
const items = listFeedbackItems(pages);

describe('feedback issues', () => {
  it('puts everything in one issue by default', () => {
    expect(listIssueNumbers(items, {})).toEqual([1]);
    expect(selectIssuePages(pages, {}, 1)).toEqual([{ ...page, images: [] }]);
  });

  it('splits one page and clears only what was sent', () => {
    const assignments = { pin: 2 };

    expect(listIssueNumbers(items, assignments)).toEqual([1, 2]);

    const [first] = selectIssuePages(pages, assignments, 1);
    const [second] = selectIssuePages(pages, assignments, 2);

    expect(first?.annotations).toEqual([]);
    expect(second?.notes).toBe('');

    if (first) {
      const rest = removeSentFeedback(page, first);

      expect(rest.notes).toBe('');
      expect(rest.annotations).toEqual([annotation]);
    }
  });

  it('keeps feedback for later', () => {
    const assignments = { pin: KEEP_FOR_LATER };

    expect(listIssueNumbers(items, assignments)).toEqual([1]);
    expect(selectIssuePages(pages, assignments, 1)[0]?.annotations).toEqual([]);
  });
});
