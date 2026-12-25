import { minimumContrast } from '@texivora/kernel';
import { z } from 'zod';
import { type ScreenshotReport, screenshotReport } from './report';
import { pageScript } from './script';

/** The contrast large text needs against its background: WCAG AA. */
const minimumLargeContrast = 3;

/** The most of a page that one screenshot has, in pixels. */
export const screenshotHeight = 1600;

type Screen = { width: number; height: number; mobile: boolean };

/** The part of a browser's page that screenshots use. */
export type Tab = {
  setContent: (html: string) => Promise<unknown>;
  /** Runs an expression in the page, and gives back what it says. */
  evaluate: (expression: string) => Promise<unknown>;
};

/** The commands of the Chrome DevTools Protocol that screenshots use. */
export type TabSession = {
  send(
    method: 'Emulation.setDeviceMetricsOverride',
    screen: Screen & { deviceScaleFactor: number },
  ): Promise<unknown>;
  send(
    method: 'Page.captureScreenshot',
    options: {
      format: 'webp';
      quality: number;
      captureBeyondViewport: boolean;
      clip: {
        x: number;
        y: number;
        width: number;
        height: number;
        scale: number;
      };
    },
  ): Promise<unknown>;
};

export type PhotographedDocument = {
  /** One page with its rules inside. An image's `src` is `#` and its ID. */
  html: string;
  /** An image that is not here is drawn as a gray box. */
  images: readonly { id: string; type: string; data: string }[];
  screens: readonly Screen[];
  /** Where each screenshot starts, in pixels from the top of the page. */
  from: number;
};

export type Photograph = { data: string; report: ScreenshotReport };

const capture = z.object({ data: z.string().min(1) });

/** Takes a picture of one page on each screen, and says what is wrong there. */
export async function photograph(
  tab: Tab,
  session: TabSession,
  { html, images, screens, from }: PhotographedDocument,
) {
  await tab.setContent(html);
  await tab.evaluate(pageScript);

  // One by one, as all of them together are too much for one message.
  for (const image of images) {
    await tab.evaluate(`screenshots.addImage(${JSON.stringify(image)})`);
  }

  await tab.evaluate('screenshots.showImages()');

  const options = JSON.stringify({
    from,
    most: screenshotHeight,
    needs: minimumContrast,
    needsLarge: minimumLargeContrast,
  });
  const taken: Photograph[] = [];

  for (const screen of screens) {
    await session.send('Emulation.setDeviceMetricsOverride', {
      ...screen,
      deviceScaleFactor: 1,
    });
    const report = screenshotReport.parse(
      await tab.evaluate(`screenshots.prepare(${options})`),
    );
    const { data } = capture.parse(
      await session.send('Page.captureScreenshot', {
        format: 'webp',
        quality: 80,
        captureBeyondViewport: true,
        clip: {
          x: 0,
          y: 0,
          width: report.width,
          height: report.to - report.from,
          scale: 1,
        },
      }),
    );

    taken.push({ data, report });
  }

  return taken;
}
