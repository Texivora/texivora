import { ScreenshotError } from '@texivora/kernel';
import { Context, Effect, Layer } from 'effect';
import { z } from 'zod';
import { Execution } from '../services/execution';
import { readReport } from './report';
import { reportId } from './script';

/** The part of Cloudflare's browser binding that screenshots use. */
export type BrowserBinding = Pick<BrowserRun, 'quickAction'>;

type Screen = { width: number; height: number; mobile: boolean };

/** How long the browser gets for each step, in milliseconds. */
const stepTime = 20_000;

const answer = z.object({
  result: z.object({ screenshot: z.string().min(1), content: z.string() }),
});

/** Why the browser refused, from its answer. */
function refusal(status: number, text: string) {
  if (status !== 429) {
    return 'failed';
  }

  return text.includes('time limit') ? 'spent' : 'busy';
}

/** Opens markup of ours in a hosted browser that can fetch nothing. */
export class PageBrowser extends Context.Service<
  PageBrowser,
  {
    photograph: (
      html: string,
      screen: Screen,
    ) => Effect.Effect<
      {
        image: { type: 'image/webp'; data: string };
        report: NonNullable<ReturnType<typeof readReport>>;
      },
      ScreenshotError,
      Execution
    >;
  }
>()('@texivora/backend/PageBrowser') {
  static layer(browser: BrowserBinding | undefined) {
    return Layer.succeed(PageBrowser, {
      photograph: Effect.fnUntraced(function* (
        html,
        { width, height, mobile },
      ) {
        const { logger } = yield* Execution;

        if (!browser) {
          return yield* Effect.fail(
            new ScreenshotError({ reason: 'unavailable' }),
          );
        }

        const taken = yield* Effect.tryPromise({
          try: async () => {
            const response = await browser.quickAction('snapshot', {
              html,
              viewport: {
                width,
                height,
                isMobile: mobile,
                hasTouch: mobile,
              },
              // Nothing in the page has an address, and nothing may get one.
              allowRequestPattern: ['^(blob|data):'],
              waitForSelector: { selector: `#${reportId}`, timeout: stepTime },
              actionTimeout: stepTime,
              cacheTTL: 0,
              screenshotOptions: { type: 'webp', quality: 80, fullPage: true },
            });

            if (!response.ok) {
              return {
                status: response.status,
                reason: refusal(response.status, await response.text()),
              } as const;
            }

            const { result } = answer.parse(await response.json());
            const report = readReport(result.content);

            return report
              ? { data: result.screenshot, report }
              : ({ status: response.status, reason: 'failed' } as const);
          },
          catch: (cause) => cause,
        }).pipe(
          Effect.catch(() =>
            Effect.succeed({ status: undefined, reason: 'failed' } as const),
          ),
        );

        if ('reason' in taken) {
          logger.diagnostic('screenshot.failed', 'warn', taken.status);

          return yield* Effect.fail(
            new ScreenshotError({ reason: taken.reason }),
          );
        }

        return {
          image: { type: 'image/webp' as const, data: taken.data },
          report: taken.report,
        };
      }),
    });
  }
}
