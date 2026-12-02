import { sortFeedbackPages } from './stats';
import type { FeedbackPages, PageFeedback } from './types';

/** The issue number used for feedback that stays in the browser for now. */
export const KEEP_FOR_LATER = 0;

export type FeedbackItem = {
  key: string;
  path: string;
  label: string;
  text: string;
};

/** Item key to issue number; anything missing is in issue 1. */
export type IssueAssignments = Record<string, number>;

export function notesKey(path: string) {
  return `${path}#notes`;
}

function hasPageNotes(page: PageFeedback) {
  return Boolean(page.notes.trim() || page.images?.length);
}

export function listFeedbackItems(pages: FeedbackPages): FeedbackItem[] {
  return sortFeedbackPages(pages).flatMap((page) => [
    ...(hasPageNotes(page)
      ? [
          {
            key: notesKey(page.path),
            path: page.path,
            label: 'Page notes',
            text: page.notes.trim() || 'Images only',
          },
        ]
      : []),
    ...page.annotations.map((annotation) => ({
      key: annotation.id,
      path: page.path,
      label: annotation.label,
      text: annotation.note || 'Images only',
    })),
  ]);
}

export function getIssueNumber(assignments: IssueAssignments, key: string) {
  return assignments[key] ?? 1;
}

/** The issues that have feedback, in order. */
export function listIssueNumbers(
  items: FeedbackItem[],
  assignments: IssueAssignments,
) {
  return [
    ...new Set(items.map((item) => getIssueNumber(assignments, item.key))),
  ]
    .filter((number) => number !== KEEP_FOR_LATER)
    .sort((first, second) => first - second);
}

/** Copies of the pages holding only what belongs to one issue. */
export function selectIssuePages(
  pages: FeedbackPages,
  assignments: IssueAssignments,
  number: number,
): PageFeedback[] {
  return sortFeedbackPages(pages)
    .map((page) => {
      const hasNotes =
        getIssueNumber(assignments, notesKey(page.path)) === number;

      return {
        ...page,
        notes: hasNotes ? page.notes : '',
        images: hasNotes ? (page.images ?? []) : [],
        annotations: page.annotations.filter(
          (annotation) => getIssueNumber(assignments, annotation.id) === number,
        ),
      };
    })
    .filter((page) => hasPageNotes(page) || page.annotations.length > 0);
}

export function suggestIssueTitle(items: FeedbackItem[]) {
  const [first] = items;
  const line = first?.text.split('\n')[0]?.trim() ?? '';

  return line.length > 80 ? `${line.slice(0, 77)}...` : line;
}
