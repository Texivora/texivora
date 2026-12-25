import type { Browser, BrowserWorker } from '@cloudflare/puppeteer';
import { ScreenshotError } from '@texivora/kernel';
import { Context, Effect, Layer } from 'effect';
import { Execution } from '../services/execution';
import {
  type Photograph,
  type PhotographedDocument,
  photograph,
} from './photograph';

/** Cloudflare's hosted browser, as Studio is bound to it. */
export type BrowserBinding = BrowserWorker;

/** How long the pictures of one page can take in all, in milliseconds. */
const mostTime = 45_000;
/** The longest wait until Cloudflare allows another browser. */
const longestWait = 20_000;
/** How long a browser that we lost stays open: the least there is. */
const idleTime = 10_000;

/** Why there is no browser, from what the library says about the answer. */
function refusal(error: unknown) {
  const message = error instanceof Error ? error.message : '';
  const status = Number(/code: (\d{3})/.exec(message)?.[1]) || undefined;

  if (status !== 429) {
    return { reason: 'failed', status } as const;
  }

  return {
    reason: message.includes('time limit') ? 'spent' : 'busy',
    status,
  } as const;
}

/**
 * Opens a browser. Cloudflare's free plan allows one in 20 seconds, so this
 * waits once for the next.
 */
async function openBrowser(binding: BrowserBinding) {
  // Few requests need it, and it is large.
  const { default: puppeteer } = await import('@cloudflare/puppeteer');
  const open = () => puppeteer.launch(binding, { keep_alive: idleTime });

  try {
    return await open();
  } catch (error) {
    if (refusal(error).reason !== 'busy') {
      throw error;
    }

    const { timeUntilNextAllowedBrowserAcquisition: wait } =
      await puppeteer.limits(binding);
    await new Promise((resolve) =>
      setTimeout(resolve, Math.min(wait, longestWait)),
    );

    return await open();
  }
}

async function photographIn(browser: Browser, document: PhotographedDocument) {
  const [page = await browser.newPage()] = await browser.pages();
  // Nothing in the page has an address, and nothing may get one.
  await page.setOfflineMode(true);

  return photograph(page, await page.createCDPSession(), document);
}

/** Opens markup of ours in a hosted browser that can load nothing. */
export class PageBrowser extends Context.Service<
  PageBrowser,
  {
    /** One picture for each screen, in their order. */
    photograph: (
      document: PhotographedDocument,
    ) => Effect.Effect<Photograph[], ScreenshotError, Execution>;
  }
>()('@texivora/backend/PageBrowser') {
  static layer(binding: BrowserBinding | undefined) {
    return Layer.succeed(PageBrowser, {
      photograph: Effect.fnUntraced(function* (document) {
        const { logger } = yield* Execution;

        if (!binding) {
          return yield* Effect.fail(
            new ScreenshotError({ reason: 'unavailable' }),
          );
        }

        return yield* Effect.acquireUseRelease(
          Effect.tryPromise({
            try: () => openBrowser(binding),
            catch: refusal,
          }),
          (browser) =>
            Effect.tryPromise({
              try: () => photographIn(browser, document),
              catch: refusal,
            }),
          // Its time counts until it is closed.
          (browser) =>
            Effect.promise(() => browser.close().catch(() => undefined)),
        ).pipe(
          Effect.timeoutOrElse({
            duration: mostTime,
            orElse: () => Effect.fail(refusal(undefined)),
          }),
          Effect.mapError(({ reason, status }) => {
            logger.diagnostic('screenshot.failed', 'warn', status);

            return new ScreenshotError({ reason });
          }),
        );
      }),
    });
  }
}
