import { minimumContrast } from '@texivora/kernel';
import { renderPageAlone } from '@texivora/page-renderer';
import { screenshotScript, settingsId } from './script';

/** The contrast large text needs against its background: WCAG AA. */
const minimumLargeContrast = 3;

/** The most of a page that one screenshot has, in pixels. */
export const screenshotHeight = 1600;

/** An image's bytes, or undefined for one that is drawn as a gray box. */
export type ScreenshotImage = {
  id: string;
  file?: { type: string; data: string } | undefined;
};

/**
 * A page as one document that needs nothing from anywhere else: its rules, its
 * images and the script that checks it are all inside. An image it shows many
 * times is in there once.
 */
export function screenshotPage({
  images,
  from,
  ...page
}: Omit<Parameters<typeof renderPageAlone>[0], 'images' | 'end'> & {
  images: readonly ScreenshotImage[];
  /** Where the screenshot starts, in pixels from the top of the page. */
  from: number;
}) {
  const settings = JSON.stringify({
    images: Object.fromEntries(
      images.flatMap(({ id, file }) => (file ? [[id, file]] : [])),
    ),
    from,
    most: screenshotHeight,
    needs: minimumContrast,
    needsLarge: minimumLargeContrast,
  });

  return renderPageAlone({
    ...page,
    images: new Map(images.map(({ id }) => [id, `#${id}`])),
    end: `<script type="application/json" id="${settingsId}">${settings.replaceAll('<', '\\u003c')}</script><script>${screenshotScript}</script>`,
  });
}
