import { composePageImage } from './composite';
import { readPageLayout, readPageScreenshot } from './storage';
import type { FeedbackImage, PageFeedback } from './types';

export type IssueDetails = { title: string; type: string };

/** Opens one GitHub issue, or throws an Error whose message can be shown. */
export async function sendIssue(pages: PageFeedback[], details: IssueDetails) {
  const content = new TextEncoder().encode(JSON.stringify({ pages, details }));
  const digest = await crypto.subtle.digest('SHA-256', content);
  const id = Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0'),
  ).join('');
  const body = new FormData();
  const reportPages = await Promise.all(
    pages.map(async (page, index) => {
      const pageImage = `page-${index + 1}.jpg`;
      const screenshot = await loadScreenshot(page.path);
      const canvas = composePageImage({
        page,
        screenshot,
        layout: screenshot ? readPageLayout(page.path) : null,
      });
      body.append('file', await toJpeg(canvas), pageImage);

      return {
        path: page.path,
        notes: page.notes.trim(),
        files: await appendImages(body, page.images),
        pageImage,
        annotations: await Promise.all(
          page.annotations.map(async (annotation) => ({
            label: annotation.label,
            note: annotation.note,
            files: await appendImages(body, annotation.images),
          })),
        ),
      };
    }),
  );
  body.append(
    'report',
    JSON.stringify({
      id,
      ...details,
      browser: navigator.userAgent,
      screen: `${window.innerWidth} x ${window.innerHeight}`,
      pages: reportPages,
    }),
  );

  const response = await fetch('/api/feedback', { method: 'POST', body });
  const data = (await response.json().catch(() => null)) as {
    number?: number;
    url?: string;
    message?: string;
  } | null;

  if (!response.ok || !data?.number || !data.url) {
    throw new Error(data?.message ?? `Sending failed (${response.status}).`);
  }

  return { number: data.number, url: data.url };
}

async function appendImages(
  body: FormData,
  images: FeedbackImage[] | undefined,
) {
  return Promise.all(
    (images ?? []).map(async (image) => {
      const name = `${image.id}.jpg`;
      const response = await fetch(image.src);
      body.append('file', await response.blob(), name);

      return name;
    }),
  );
}

function toJpeg(canvas: HTMLCanvasElement) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) =>
        blob
          ? resolve(blob)
          : reject(new Error('The page image could not be made.')),
      'image/jpeg',
      0.85,
    );
  });
}

function loadScreenshot(path: string) {
  const src = readPageScreenshot(path);

  if (!src) {
    return Promise.resolve(null);
  }

  return new Promise<HTMLImageElement | null>((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    // A broken screenshot must not block sending.
    image.onerror = () => resolve(null);
    image.src = src;
  });
}
