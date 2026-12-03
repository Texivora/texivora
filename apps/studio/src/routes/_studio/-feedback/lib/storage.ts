import type {
  FeedbackDrafts,
  FeedbackPages,
  FeedbackRect,
  PageFeedback,
  PageLayout,
} from './types';

const PAGE_KEY_PREFIX = 'texivora-feedback:page:';
const SCREENSHOT_KEY_PREFIX = 'texivora-feedback:screenshot:';
const LAYOUT_KEY_PREFIX = 'texivora-feedback:layout:';
const DRAFTS_KEY = 'texivora-feedback:drafts';

export function readFeedbackPages() {
  const pages: FeedbackPages = {};

  for (let index = 0; index < window.localStorage.length; index++) {
    const key = window.localStorage.key(index);

    if (!key?.startsWith(PAGE_KEY_PREFIX)) {
      continue;
    }

    try {
      const page = JSON.parse(
        window.localStorage.getItem(key) ?? '',
      ) as PageFeedback;
      pages[page.path] = page;
    } catch {
      // Skip entries that aren't valid JSON instead of breaking the whole list.
    }
  }

  return pages;
}

export function readPageFeedback(path: string) {
  try {
    return JSON.parse(
      window.localStorage.getItem(PAGE_KEY_PREFIX + path) ?? '',
    ) as PageFeedback;
  } catch {
    return null;
  }
}

/** Throws when browser storage is full; callers decide how to surface that. */
export function writePageFeedback(page: PageFeedback) {
  window.localStorage.setItem(
    PAGE_KEY_PREFIX + page.path,
    JSON.stringify(page),
  );
}

/** `keepScreenshot` keeps the page's screenshot and layout for drafts that aren't saved yet. */
export function removePageFeedback(
  path: string,
  { keepScreenshot = false } = {},
) {
  window.localStorage.removeItem(PAGE_KEY_PREFIX + path);

  if (!keepScreenshot) {
    window.localStorage.removeItem(SCREENSHOT_KEY_PREFIX + path);
    window.localStorage.removeItem(LAYOUT_KEY_PREFIX + path);
  }
}

export function readPageScreenshot(path: string) {
  return window.localStorage.getItem(SCREENSHOT_KEY_PREFIX + path);
}

/**
 * Screenshots live under their own key so a full storage quota only costs the
 * screenshot, never the notes. Returns `false` when the image didn't fit.
 */
export function writePageScreenshot(path: string, dataUrl: string) {
  const key = SCREENSHOT_KEY_PREFIX + path;

  try {
    window.localStorage.setItem(key, dataUrl);

    return true;
  } catch (error) {
    if (!isQuotaExceededError(error)) {
      throw error;
    }

    // Drop the stale screenshot so it doesn't show an outdated page.
    window.localStorage.removeItem(key);

    return false;
  }
}

/** `null` for screenshots saved before annotation positions were recorded. */
export function readPageLayout(path: string): PageLayout | null {
  try {
    const layout = JSON.parse(
      window.localStorage.getItem(LAYOUT_KEY_PREFIX + path) ?? '',
    ) as Omit<PageLayout, 'rects'> & {
      rects: Record<string, FeedbackRect | FeedbackRect[]>;
    };

    return {
      ...layout,
      // Layouts saved before several elements could share a note hold one box.
      rects: Object.fromEntries(
        Object.entries(layout.rects).map(([id, rects]) => [id, [rects].flat()]),
      ),
    };
  } catch {
    return null;
  }
}

/** Saved next to the screenshot; a stale layout is dropped when it doesn't fit. */
export function writePageLayout(path: string, layout: PageLayout) {
  const key = LAYOUT_KEY_PREFIX + path;

  try {
    window.localStorage.setItem(key, JSON.stringify(layout));
  } catch (error) {
    if (!isQuotaExceededError(error)) {
      throw error;
    }

    window.localStorage.removeItem(key);
  }
}

export function readFeedbackDrafts() {
  try {
    return JSON.parse(
      window.localStorage.getItem(DRAFTS_KEY) ?? '{}',
    ) as FeedbackDrafts;
  } catch {
    return {};
  }
}

/** Throws when browser storage is full; callers decide how to surface that. */
export function writeFeedbackDrafts(drafts: FeedbackDrafts) {
  if (Object.keys(drafts).length === 0) {
    window.localStorage.removeItem(DRAFTS_KEY);

    return;
  }

  window.localStorage.setItem(DRAFTS_KEY, JSON.stringify(drafts));
}

export function isQuotaExceededError(error: unknown) {
  return (
    error instanceof DOMException &&
    (error.name === 'QuotaExceededError' ||
      error.name === 'NS_ERROR_DOM_QUOTA_REACHED')
  );
}
