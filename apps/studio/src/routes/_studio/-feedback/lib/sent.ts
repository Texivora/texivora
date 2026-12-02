import type { PageFeedback } from './types';

/**
 * What's left of `current` once the feedback in `sent` (the copy of the page that was sent) is
 * removed. Only what was sent unchanged is removed, so anything added or edited while the
 * send was running stays: notes that changed, images and annotations that weren't sent, and
 * annotations edited since (their `updatedAt` moved on).
 */
export function removeSentFeedback(
  current: PageFeedback,
  sent: PageFeedback,
): PageFeedback {
  const sentImageIds = new Set((sent.images ?? []).map((image) => image.id));
  const sentAnnotations = new Map(
    sent.annotations.map((annotation) => [annotation.id, annotation]),
  );

  return {
    ...current,
    notes: current.notes === sent.notes ? '' : current.notes,
    images: (current.images ?? []).filter(
      (image) => !sentImageIds.has(image.id),
    ),
    annotations: current.annotations.filter(
      (annotation) =>
        sentAnnotations.get(annotation.id)?.updatedAt !== annotation.updatedAt,
    ),
  };
}
