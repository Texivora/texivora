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

/**
 * How long each step can take, in milliseconds. They are less than the minute
 * an agent waits, also together. Opening has the wait below in it.
 */
const mostTime = { open: 30_000, photograph: 20_000, close: 5_000 };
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
 * waits once for the next. When nobody waits for it any more, it opens none or
 * closes it again.
 */
async function openBrowser(binding: BrowserBinding, signal: AbortSignal) {
  // Few requests need it, and it is large.
  const { default: puppeteer } = await import('@cloudflare/puppeteer');

  async function open() {
    signal.throwIfAborted();
    const browser = await puppeteer.launch(binding, { keep_alive: idleTime });

    if (signal.aborted) {
      await browser.close();
    }

    return browser;
  }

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

/** Ends a step that takes too long, whatever it is doing. */
function within(duration: number) {
  return Effect.timeoutOrElse({
    duration,
    orElse: () => Effect.fail(refusal(undefined)),
  });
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
            try: (signal) => openBrowser(binding, signal),
            catch: refusal,
          }).pipe(within(mostTime.open)),
          (browser) =>
            Effect.tryPromise({
              try: () => photographIn(browser, document),
              catch: refusal,
            }).pipe(within(mostTime.photograph)),
          // Its time counts until it is closed.
          (browser) =>
            Effect.promise(() => browser.close().catch(() => undefined)).pipe(
              Effect.timeoutOption(mostTime.close),
            ),
        ).pipe(
          Effect.mapError(({ reason, status }) => {
            logger.diagnostic('screenshot.failed', 'warn', status);

            return new ScreenshotError({ reason });
          }),
        );
      }),
    });
  }
}
