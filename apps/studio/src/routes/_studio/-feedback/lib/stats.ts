import type { FeedbackPages } from './types';

/** Page notes count as one item per page, plus one per element annotation. */
function countFeedbackItems(pages: FeedbackPages) {
  return Object.values(pages).reduce(
    (total, page) =>
      total +
      (page.notes.trim() || page.images?.length ? 1 : 0) +
      page.annotations.length,
    0,
  );
}

function sortFeedbackPages(pages: FeedbackPages) {
  return Object.values(pages).sort((a, b) => a.path.localeCompare(b.path));
}

export { countFeedbackItems, sortFeedbackPages };
