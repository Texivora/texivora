import { itemPageAddress } from '@texivora/kernel';
import { Effect } from 'effect';
import type { Drafted } from './draft-records';
import { DrawnSites, type UndrawnPage } from './drawn-sites';
import { pageFiles, SitePages, shownImages, siteFiles } from './site-pages';

/**
 * An app's site as publishing these pages now would make it, to look at. It
 * leaves out the `hidden` ones.
 */
export const drawnApp = Effect.fnUntraced(function* (
  project: {
    id: string;
    workspaceId: string;
    name: string;
    description: string;
  },
  partId: string,
  pages: readonly UndrawnPage[],
  drafted?: Drafted,
) {
  const drawnSites = yield* DrawnSites;
  const sitePages = yield* SitePages;
  const { site, drawn: all } = yield* drawnSites.drawSite(
    project,
    partId,
    // Links to a page that the person can't see don't tell its address.
    pages.map((page) =>
      page.hidden
        ? {
            ...page,
            slug: page.document.itemsOf ? itemPageAddress(page.id) : page.id,
          }
        : page,
    ),
    drafted,
  );
  const hidden = new Set(
    pages.filter((page) => page.hidden).map(({ id }) => id),
  );
  // Others can link to a page that the person can't see, so it is left out
  // only once all are drawn.
  const drawn = all.map((page) =>
    hidden.has(page.pageId) ? { ...page, missing: true } : page,
  );
  const images = yield* sitePages.libraryImages(
    project.id,
    shownImages(drawn.filter(({ missing }) => !missing)),
    drafted?.draftId,
  );

  return {
    files: siteFiles(site, drawn, images),
    fileOf: (pageId: string, item?: string) =>
      pageFiles(site, drawn, pageId).find(
        (page) => item === undefined || page.item === item,
      )?.file,
  };
});
