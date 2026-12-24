import { WebsiteThemeError } from '@texivora/kernel';
import type { ImportedTheme } from '@texivora/theme-import';
import { Context, Effect } from 'effect';
import type { Send } from './address';
import { createDownloader } from './download';

/** Sends the requests that read a website. */
export const WebsiteFetch = Context.Reference<Send>(
  '@texivora/backend/WebsiteFetch',
  { defaultValue: () => (address, init) => fetch(address, init) },
);

/** The design of the website at an address, as far as its styles tell. */
export const readWebsiteTheme = Effect.fnUntraced(function* (address: URL) {
  const send = yield* WebsiteFetch;
  const { page, stylesheet } = createDownloader(send);
  const found = yield* Effect.tryPromise({
    try: () => page(address.href),
    catch: (cause) =>
      new WebsiteThemeError({ reason: 'unreachable' }, { cause }),
  });
  // Only needed here, and too large to load with every request.
  const { findStylesheets, readImports, readWebsite, wrapStyles } =
    yield* Effect.promise(() => import('@texivora/theme-import/website'));
  const theme = yield* Effect.tryPromise({
    try: async (): Promise<ImportedTheme | undefined> => {
      const sheets = await Promise.all(
        findStylesheets(found.text, found.address.href).map(async (sheet) => {
          const own =
            'css' in sheet
              ? { address: found.address, css: sheet.css }
              : await stylesheet(sheet.href);

          if (!own) {
            return '';
          }

          const start = await Promise.all(
            readImports(own.css).map(async (item) => {
              if ('css' in item) {
                return item.css;
              }

              const imported = URL.canParse(item.href, own.address)
                ? await stylesheet(new URL(item.href, own.address).href)
                : undefined;

              return wrapStyles(imported?.css ?? '', item.around);
            }),
          );

          return wrapStyles([...start, own.css].join('\n'), sheet.around);
        }),
      );

      return readWebsite(found.text, sheets.join('\n'));
    },
    catch: (cause) => new WebsiteThemeError({ reason: 'empty' }, { cause }),
  });

  if (!theme) {
    return yield* Effect.fail(new WebsiteThemeError({ reason: 'empty' }));
  }

  return { site: found.address.hostname, theme };
});
