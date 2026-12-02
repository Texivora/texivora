import { isSameImages } from './images';
import type { FeedbackDraft, FeedbackDrafts, PageFeedback } from './types';

export function getNotesDraftKey(path: string) {
  return `${path}#notes`;
}

export function getAnnotationDraftKey(
  path: string,
  annotationId: string | null,
  selector: string,
) {
  return annotationId
    ? `${path}#annotation:${annotationId}`
    : `${path}#new:${selector}`;
}

export function getDraftKey(draft: FeedbackDraft) {
  if (draft.kind === 'notes') {
    return getNotesDraftKey(draft.path);
  }

  return getAnnotationDraftKey(draft.path, draft.annotationId, draft.selector);
}

/** The images already saved for what a draft edits; `[]` for a new annotation. */
export function getSavedDraftImages(
  draft: FeedbackDraft,
  page: PageFeedback | undefined,
) {
  if (draft.kind === 'notes') {
    return page?.images ?? [];
  }

  return (
    page?.annotations.find((annotation) => annotation.id === draft.annotationId)
      ?.images ?? []
  );
}

/** A draft that matches what's already saved isn't unsaved feedback, so it gets dropped. */
export function isDraftUnchanged(
  draft: FeedbackDraft,
  page: PageFeedback | undefined,
) {
  if (draft.kind === 'notes') {
    return (
      draft.text === (page?.notes ?? '') &&
      isSameImages(draft.images ?? page?.images, page?.images)
    );
  }

  const saved = page?.annotations.find(
    (annotation) => annotation.id === draft.annotationId,
  );

  return (
    draft.text.trim() === (saved?.note ?? '') &&
    (!saved || saved.selector === draft.selector) &&
    isSameImages(draft.images ?? saved?.images, saved?.images)
  );
}

/** Folds one draft into a page. Annotations with no text or images are skipped, like the editor's Save. */
export function applyDraft(
  page: PageFeedback,
  draft: FeedbackDraft,
): PageFeedback {
  const now = Date.now();

  if (draft.kind === 'notes') {
    return { ...page, notes: draft.text, images: draft.images ?? page.images };
  }

  const note = draft.text.trim();
  const saved = page.annotations.find(
    (annotation) => annotation.id === draft.annotationId,
  );
  const images = draft.images ?? saved?.images ?? [];

  if (!note && images.length === 0) {
    return page;
  }

  if (saved) {
    return {
      ...page,
      annotations: page.annotations.map((annotation) =>
        annotation.id === draft.annotationId
          ? {
              ...annotation,
              selector: draft.selector,
              label: draft.label,
              note,
              images,
              updatedAt: now,
            }
          : annotation,
      ),
    };
  }

  return {
    ...page,
    annotations: [
      ...page.annotations,
      {
        id: draft.annotationId ?? crypto.randomUUID(),
        selector: draft.selector,
        label: draft.label,
        note,
        images,
        createdAt: draft.createdAt ?? now,
        updatedAt: now,
      },
    ],
  };
}

export function sortFeedbackDrafts(drafts: FeedbackDrafts) {
  return Object.entries(drafts).sort(([a], [b]) => a.localeCompare(b));
}
