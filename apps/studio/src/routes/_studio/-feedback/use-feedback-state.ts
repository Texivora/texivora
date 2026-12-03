import { useLocation } from '@tanstack/react-router';
import { useEffect, useRef, useState } from 'react';
import {
  applyDraft,
  getAnnotationDraftKey,
  getDraftKey,
  getNotesDraftKey,
  getSavedDraftImages,
  isDraftUnchanged,
} from './lib/drafts';
import { measurePageLayout } from './lib/layout';
import { removeSentFeedback } from './lib/sent';
import {
  isQuotaExceededError,
  readFeedbackDrafts,
  readFeedbackPages,
  readPageFeedback,
  removePageFeedback,
  writeFeedbackDrafts,
  writePageFeedback,
  writePageLayout,
  writePageScreenshot,
} from './lib/storage';
import type {
  AnnotationDraft,
  FeedbackAnnotation,
  FeedbackDraft,
  FeedbackDrafts,
  FeedbackImage,
  FeedbackPages,
  FeedbackStatus,
  PageFeedback,
} from './lib/types';
import { useFeedbackView } from './use-feedback-view';

const SCREENSHOT_SKIPPED: FeedbackStatus = {
  tone: 'info',
  message:
    'Saved. The page changed before the screenshot was taken, so it was skipped; press Save on that page to take one.',
};

export function useFeedbackState() {
  const pathname = useLocation({ select: (location) => location.pathname });
  const [ready, setReady] = useState(false);
  const [pages, setPages] = useState<FeedbackPages>({});
  const [drafts, setDrafts] = useState<FeedbackDrafts>({});
  const { panelOpen, setPanelOpen, reviewOpen, setReviewOpen } =
    useFeedbackView();
  const [isAnnotating, setAnnotating] = useState(false);
  // Reviewing pauses annotating, so its toolbar does not cover the review.
  const annotating = isAnnotating && !reviewOpen;
  const [status, setStatus] = useState<FeedbackStatus | null>(null);
  const [annotationEditor, setAnnotationEditor] =
    useState<AnnotationDraft | null>(null);
  const [sending, setSending] = useState(false);
  // Set synchronously, so a double-click can't start a second send before the re-render.
  const sendingRef = useRef(false);
  // Latest committed values, for updates that finish after an await (e.g. image compression),
  // when the render that started them has gone stale.
  const pagesRef = useRef(pages);
  const draftsRef = useRef(drafts);

  useEffect(() => {
    const storedPages = readFeedbackPages();
    const storedDrafts = readFeedbackDrafts();

    pagesRef.current = storedPages;
    draftsRef.current = storedDrafts;
    setPages(storedPages);
    setDrafts(storedDrafts);
    setReady(true);
  }, []);

  function reportStorageError(error: unknown) {
    setStatus({
      tone: 'error',
      message: isQuotaExceededError(error)
        ? 'Browser storage is full, so this change only lasts until you reload. Clear some feedback to free up space.'
        : 'This browser blocked saving feedback, so it only lasts until you reload.',
    });
  }

  /** Applies page updates in one pass, so saving several pages at once can't drop any. */
  function commitPages(
    updates: Record<string, (page: PageFeedback) => PageFeedback>,
  ) {
    const now = Date.now();
    const nextPages = { ...pagesRef.current };

    for (const [path, update] of Object.entries(updates)) {
      const next = {
        ...update(nextPages[path] ?? createEmptyPage(path)),
        updatedAt: now,
      };

      if (isPageEmpty(next)) {
        delete nextPages[path];
      } else {
        nextPages[path] = next;
      }
    }

    pagesRef.current = nextPages;
    setPages(nextPages);

    try {
      for (const path of Object.keys(updates)) {
        const page = nextPages[path];

        if (page) {
          writePageFeedback(page);
        } else {
          // Unsaved drafts on the page still need its screenshot once they're saved and sent.
          removePageFeedback(path, { keepScreenshot: hasDraftsFor(path) });
        }
      }
    } catch (error) {
      reportStorageError(error);
    }
  }

  function commitPage(
    path: string,
    update: (page: PageFeedback) => PageFeedback,
  ) {
    commitPages({ [path]: update });
  }

  function commitDrafts(next: FeedbackDrafts) {
    const previousPaths = new Set(
      Object.values(draftsRef.current).map((draft) => draft.path),
    );

    draftsRef.current = next;
    setDrafts(next);

    try {
      writeFeedbackDrafts(next);
    } catch (error) {
      reportStorageError(error);
    }

    // However the drafts went away (saved, discarded, or typed back to the saved value).
    removeOrphanedScreenshots([...previousPaths]);
  }

  function omitDrafts(keep: (key: string, draft: FeedbackDraft) => boolean) {
    return Object.fromEntries(
      Object.entries(draftsRef.current).filter(([key, draft]) =>
        keep(key, draft),
      ),
    );
  }

  /** Stores what's typed but not saved yet; a draft that matches the saved value is dropped. */
  function updateDraft(draft: FeedbackDraft) {
    const key = getDraftKey(draft);
    const { [key]: _previous, ...rest } = draftsRef.current;

    commitDrafts(
      isDraftUnchanged(draft, pagesRef.current[draft.path])
        ? rest
        : { ...rest, [key]: draft },
    );
  }

  /**
   * Changes a draft's images against the latest draft rather than the render that started the
   * change, so text typed (or images added) while an image was compressing isn't overwritten.
   */
  function updateDraftImages(
    draft: FeedbackDraft,
    update: (images: FeedbackImage[]) => FeedbackImage[],
  ) {
    const latest = draftsRef.current[getDraftKey(draft)];
    const saved = getSavedDraftImages(draft, pagesRef.current[draft.path]);

    updateDraft({
      ...draft,
      text: latest?.text ?? draft.text,
      images: update(latest?.images ?? saved),
    });
  }

  /**
   * Closes the annotation editor when a bulk save just saved its draft: left open, it would show
   * the note it opened with, and a new annotation's editor would save a second copy.
   */
  function closeEditorForSaved(saved: FeedbackDraft[]) {
    const savedKeys = new Set(saved.map(getDraftKey));

    setAnnotationEditor((current) =>
      current &&
      savedKeys.has(
        getAnnotationDraftKey(
          current.path,
          current.annotationId,
          current.selector,
        ),
      )
        ? null
        : current,
    );
  }

  function hasDraftsFor(path: string) {
    return Object.values(draftsRef.current).some(
      (draft) => draft.path === path,
    );
  }

  /** Drops screenshots kept only for drafts, once those drafts are gone and no page uses them. */
  function removeOrphanedScreenshots(paths: string[]) {
    for (const path of paths) {
      if (!pagesRef.current[path] && !hasDraftsFor(path)) {
        removePageFeedback(path);
      }
    }
  }

  function discardDraft(key: string) {
    commitDrafts(omitDrafts((draftKey) => draftKey !== key));
  }

  function discardAllDrafts() {
    commitDrafts({});
  }

  /**
   * Saves every draft, then screenshots the current page if any of them were on it. Returns the
   * saved pages, since `pages` in the caller's render doesn't have them yet.
   */
  async function saveAllDrafts() {
    const draftList = Object.values(draftsRef.current);
    const updates: Record<string, (page: PageFeedback) => PageFeedback> = {};

    for (const path of new Set(draftList.map((draft) => draft.path))) {
      const pageDrafts = draftList.filter((draft) => draft.path === path);

      updates[path] = (page) => pageDrafts.reduce(applyDraft, page);
    }

    commitPages(updates);
    commitDrafts({});
    closeEditorForSaved(draftList);

    if (updates[pathname]) {
      await captureScreenshot();
    } else {
      setStatus({ tone: 'success', message: 'Saved all unsaved feedback.' });
    }

    return pagesRef.current;
  }

  /** Saves the drafts (notes and annotations) on one page, leaving other pages' drafts alone. */
  function savePageDrafts(path: string) {
    const pageDrafts = Object.values(draftsRef.current).filter(
      (draft) => draft.path === path,
    );

    if (pageDrafts.length === 0) {
      return;
    }

    commitPage(path, (page) => pageDrafts.reduce(applyDraft, page));
    commitDrafts(omitDrafts((_key, draft) => draft.path !== path));
    closeEditorForSaved(pageDrafts);
  }

  function savePageNotes(path: string, notes: string, images: FeedbackImage[]) {
    commitPage(path, (page) => ({ ...page, notes, images }));
    discardDraft(getNotesDraftKey(path));
  }

  function saveAnnotation(path: string, annotation: FeedbackAnnotation) {
    const draftKeys = [
      getAnnotationDraftKey(path, annotation.id, annotation.selector),
      getAnnotationDraftKey(path, null, annotation.selector),
    ];

    commitPage(path, (page) => {
      const exists = page.annotations.some((item) => item.id === annotation.id);

      return {
        ...page,
        annotations: exists
          ? page.annotations.map((item) =>
              item.id === annotation.id ? annotation : item,
            )
          : [...page.annotations, annotation],
      };
    });
    commitDrafts(omitDrafts((key) => !draftKeys.includes(key)));
  }

  function deleteAnnotation(path: string, annotationId: string) {
    commitPage(path, (page) => ({
      ...page,
      annotations: page.annotations.filter((item) => item.id !== annotationId),
    }));
    discardDraft(getAnnotationDraftKey(path, annotationId, ''));
    setAnnotationEditor((current) =>
      current?.annotationId === annotationId ? null : current,
    );
  }

  function clearPage(path: string) {
    removePageFeedback(path);
    const { [path]: _removed, ...rest } = pagesRef.current;

    pagesRef.current = rest;
    setPages(rest);
    commitDrafts(omitDrafts((_key, draft) => draft.path !== path));
    setAnnotationEditor((current) => (current?.path === path ? null : current));
    setStatus({ tone: 'info', message: `Cleared feedback for ${path}.` });
  }

  function clearAll() {
    const paths = [
      ...Object.keys(pagesRef.current),
      ...Object.values(draftsRef.current).map((draft) => draft.path),
    ];

    for (const path of new Set(paths)) {
      removePageFeedback(path);
    }

    pagesRef.current = {};
    setPages({});
    commitDrafts({});
    setAnnotationEditor(null);
    setAnnotating(false);
    setStatus({ tone: 'info', message: 'Cleared all feedback.' });
  }

  /**
   * After a send succeeded: removes the feedback that went out (pages left empty lose their
   * screenshot and layout too, unless they still have drafts). Compares
   * against the latest pages, so anything added or edited during the send stays, and drafts
   * aren't touched.
   */
  function recordSent(sentPages: PageFeedback[]) {
    const updates: Record<string, (page: PageFeedback) => PageFeedback> = {};

    for (const sentPage of sentPages) {
      if (pagesRef.current[sentPage.path]) {
        updates[sentPage.path] = (page) => removeSentFeedback(page, sentPage);
      }
    }

    commitPages(updates);
  }

  /** Claims the one send allowed at a time, shared by every Send button; `false` if one is running. */
  function startSending() {
    if (sendingRef.current) {
      return false;
    }

    sendingRef.current = true;
    setSending(true);

    return true;
  }

  function finishSending() {
    sendingRef.current = false;
    setSending(false);
  }

  /**
   * Screenshots the current page once the latest render has painted, and records where each
   * annotated element is so the sent report and /feedback can draw pins on the image.
   */
  async function captureScreenshot() {
    const path = pathname;

    setStatus({ tone: 'info', message: 'Saving a screenshot of this page...' });
    await waitForPaint();

    try {
      const { capturePageScreenshot } = await import('./lib/screenshot');

      if (hasNavigatedFrom(path)) {
        setStatus(SCREENSHOT_SKIPPED);

        return;
      }

      // Read from storage: the annotation saved just before this call isn't in `pages` yet.
      const layout = measurePageLayout(
        readPageFeedback(path)?.annotations ?? [],
      );
      const dataUrl = await capturePageScreenshot();

      // Navigating mid-capture would store another page's image under this path.
      if (hasNavigatedFrom(path)) {
        setStatus(SCREENSHOT_SKIPPED);

        return;
      }

      const stored = writePageScreenshot(path, dataUrl);

      if (stored) {
        writePageLayout(path, layout);
      }

      setStatus(
        stored
          ? {
              tone: 'success',
              message: 'Saved, with a screenshot of this page.',
            }
          : {
              tone: 'error',
              message:
                'Saved, but browser storage is full so the screenshot was skipped. Clear some feedback to make room.',
            },
      );
    } catch (error) {
      console.error('Feedback screenshot failed', error);
      setStatus({
        tone: 'error',
        message: 'Saved, but the screenshot could not be captured.',
      });
    }
  }

  return {
    ready,
    pathname,
    pages,
    drafts,
    panelOpen,
    setPanelOpen,
    reviewOpen,
    setReviewOpen,
    annotating,
    setAnnotating,
    status,
    setStatus,
    annotationEditor,
    setAnnotationEditor,
    sending,
    startSending,
    finishSending,
    recordSent,
    updateDraft,
    updateDraftImages,
    discardDraft,
    discardAllDrafts,
    saveAllDrafts,
    savePageDrafts,
    savePageNotes,
    saveAnnotation,
    deleteAnnotation,
    clearPage,
    clearAll,
    captureScreenshot,
  };
}

function createEmptyPage(path: string): PageFeedback {
  return { path, notes: '', annotations: [], updatedAt: Date.now() };
}

function isPageEmpty(page: PageFeedback) {
  return (
    !page.notes.trim() && !page.images?.length && page.annotations.length === 0
  );
}

function waitForPaint() {
  return new Promise<void>((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
  });
}

/** Whether the reviewer left `path` while a screenshot of it was being taken. */
function hasNavigatedFrom(path: string) {
  return window.location.pathname !== path;
}
