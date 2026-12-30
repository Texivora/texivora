import { Buffer } from 'node:buffer';
import { auditEvents, projectParts } from '@texivora/database/schema';
import {
  AccessDeniedError,
  type AppPartKind,
  baseSizeClass,
  drawnFonts,
  expandCopies,
  IconMissingError,
  iconKey,
  isAppPart,
  missingTokens,
  type PageDocument,
  PluginActionMissingError,
  PluginElementMissingError,
  type ProjectTheme,
  pageAssetIds,
  pageFrames,
  pageIcons,
  pluginElementKey,
  pluginNodes,
  type ResolvedStates,
  ScreenshotError,
  type SizeClass,
  sizeClass,
  type ThemeScheme,
  ThemeTokenMissingError,
  usedPluginActions,
} from '@texivora/kernel';
import { renderPageAlone } from '@texivora/page-renderer';
import { and, eq, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { PageBrowser } from '../screenshots/browser';
import { describeProblems } from '../screenshots/report';
import { Actor } from './actor';
import { Applications } from './applications';
import { Components } from './components';
import { Database } from './database';
import { joinedComponents } from './draft-components';
import type { Drafted } from './draft-records';
import { Execution } from './execution';
import { Fonts } from './fonts';
import { underHourlyLimit } from './hourly-limit';
import { Icons } from './icons';
import { isInProject } from './ownership';
import { drawnElements } from './page-elements';
import { PluginActions } from './plugin-actions';
import { PublishedQueries } from './published-queries';
import { SiteData } from './site-data';
import { SitePages, type SiteVariables } from './site-pages';
import { Storage } from './storage';
import { Themes } from './themes';

/** How often pages can be photographed in an hour, in all workspaces of an owner. */
const screenshotsPerHour = 60;
/**
 * The most a page's images hold together. They are in memory several times
 * while a screenshot is taken.
 */
const maximumImageBytes = 8 * 1024 * 1024;

/** The same for the files of its fonts, which are part of its markup. */
const maximumFontBytes = 2 * 1024 * 1024;

/** The screens a page is shown on, as Studio previews them. */
const screens = {
  compact: { ...pageFrames.phone, mobile: true },
  medium: { ...pageFrames.tablet, mobile: true },
  expanded: { ...pageFrames.laptop, mobile: false },
} as const satisfies Record<SizeClass, unknown>;

/** A page, as its designer can read it. */
export type PhotographedPage = {
  id: string;
  partId: string;
  name: string;
  document: PageDocument;
  /** The kind of app it is in, for a page of an app that is only a draft. */
  kind?: AppPartKind | undefined;
  /** What only this draft has for the page to use. */
  drafted?: Drafted | undefined;
};

export type ScreenshotOptions = {
  /** The screens to show it on, which are all of them without this. */
  sizes?: readonly SizeClass[] | undefined;
  /** Which colors to use, for a theme that follows the visitor's device. */
  scheme?: ThemeScheme | undefined;
  /** Where each screenshot starts, in pixels from the top of the page. */
  from?: number | undefined;
  /** The address of the item to show, for a page made for each item. */
  item?: string | undefined;
  /** Used instead of the saved theme, which stays as it is. */
  theme?: ProjectTheme | undefined;
};

const makeScreenshots = Effect.gen(function* () {
  const { db, query, commit } = yield* Database;
  const applications = yield* Applications;
  const execution = yield* Execution;
  const themes = yield* Themes;
  const components = yield* Components;
  const fonts = yield* Fonts;
  const icons = yield* Icons;
  const pluginActions = yield* PluginActions;
  const siteData = yield* SiteData;
  const sitePages = yield* SitePages;
  const queries = yield* PublishedQueries;
  const storage = yield* Storage;
  const browser = yield* PageBrowser;

  /** Counts one use of the browser, which is what the limit reads. */
  const count = Effect.fnUntraced(function* (
    projectId: string,
    workspaceId: string,
  ) {
    const actor = yield* Actor;
    const operation = 'page.photographed';

    yield* commit(
      sql`${isInProject(actor.id, projectId)} AND ${underHourlyLimit(workspaceId, operation, screenshotsPerHour)}`,
      [
        db.insert(auditEvents).values({
          id: crypto.randomUUID(),
          actorId: actor.id,
          workspaceId,
          applicationId: projectId,
          operation,
          executionId: execution.id,
          agentId: execution.agent?.id,
        }),
      ],
    ).pipe(
      Effect.catchIf(
        (error) => error instanceof AccessDeniedError,
        // Permission was checked above, so the guard failed on the limit.
        () => Effect.fail(new ScreenshotError({ reason: 'limit' })),
      ),
    );
  });

  /** The address of the item a page is shown for, if it is made for items. */
  const shownItem = Effect.fnUntraced(function* (
    projectId: string,
    { itemsOf }: PageDocument,
    { backendId, draftId, converted, collections }: SiteVariables,
    wanted: string | undefined,
  ) {
    const collection = collections.find(({ id }) => id === itemsOf);

    if (!itemsOf) {
      return undefined;
    }

    const published =
      collection && backendId
        ? yield* queries.publishedAddresses(
            { projectId, backendId, draftId, converted },
            collection,
          )
        : [];
    const item = wanted
      ? published.find(({ slug }) => slug === wanted)
      : published[0];

    if (!item) {
      return yield* Effect.fail(new ScreenshotError({ reason: 'item' }));
    }

    return item.slug;
  });

  /**
   * The images a page shows. The smallest come first, so as few as possible
   * are left out of a page with more than fit.
   */
  const readImages = Effect.fnUntraced(function* (
    projectId: string,
    document: PageDocument,
    draftId: string | undefined,
  ) {
    const assets = yield* sitePages.libraryImages(
      projectId,
      [...new Set(pageAssetIds(document))],
      draftId,
    );
    const kept = assets
      .filter(({ deletedAt }) => !deletedAt)
      .sort((one, other) => one.size - other.size);
    let total = 0;

    return yield* Effect.forEach(kept, ({ id, key, contentType, size }) =>
      Effect.gen(function* () {
        total += size;
        const bytes =
          total <= maximumImageBytes ? yield* storage.bytes(key) : null;

        return {
          id,
          type: contentType,
          data: bytes ? Buffer.from(bytes).toString('base64') : undefined,
        };
      }),
    );
  });

  /**
   * The fonts of a page, with each file as an address that holds all of it.
   * Those that most text needs come first, and others are left out once it is
   * too much.
   */
  const readFonts = Effect.fnUntraced(function* (
    project: { id: string; workspaceId: string },
    families: readonly string[],
  ) {
    const used = yield* fonts.filesOf(project, families);
    const addresses = new Map<string, string>();
    let total = 0;

    for (const face of used.fonts.flatMap(({ faces }) => faces)) {
      const bytes =
        total < maximumFontBytes
          ? yield* fonts.bytesOf(project.id, face)
          : null;
      total += bytes?.byteLength ?? 0;

      if (bytes && total <= maximumFontBytes) {
        addresses.set(
          face.file,
          `data:font/woff2;base64,${Buffer.from(bytes).toString('base64')}`,
        );
      }
    }

    return { fonts: used.fonts, addresses };
  });

  /** A page as it would be published now, with its live data. */
  const drawPage = Effect.fnUntraced(function* (
    projectId: string,
    page: PhotographedPage,
    theme: ProjectTheme,
    wantedItem: string | undefined,
  ) {
    const { id, name, partId } = page;
    const saved = yield* components.currentComponents(projectId);
    const document = expandCopies(
      page.document,
      joinedComponents(
        saved.components.components,
        page.drafted?.components,
        page.drafted?.removed,
      ),
    );

    if (missingTokens(document, theme).length > 0) {
      return yield* Effect.fail(new ThemeTokenMissingError({ pages: [name] }));
    }

    const drawings = yield* icons.drawings(projectId, pageIcons(document));

    if (
      pageIcons(document).some((icon) => !drawings.icons.has(iconKey(icon)))
    ) {
      return yield* Effect.fail(new IconMissingError({ pages: [name] }));
    }

    const actions = yield* pluginActions.readActions(projectId, [document]);

    if (usedPluginActions(document).some((key) => !actions.has(key))) {
      return yield* Effect.fail(
        new PluginActionMissingError({ pages: [name] }),
      );
    }

    const elements = drawnElements([document]);

    if (
      pluginNodes(document).some(
        (node) => !elements.has(pluginElementKey(node)),
      )
    ) {
      return yield* Effect.fail(
        new PluginElementMissingError({ pages: [name] }),
      );
    }

    const pages = [{ id, name, document }];
    const variables = yield* siteData.pagesVariables(
      projectId,
      partId,
      pages,
      page.drafted,
    );
    const item = yield* shownItem(projectId, document, variables, wantedItem);
    const content = yield* siteData.readData(projectId, variables, pages, {
      item,
      search: new Map(),
    });
    const [drawn] = yield* siteData.drawPages(pages, variables, content);

    if (!drawn || drawn.missing) {
      return yield* Effect.fail(new ScreenshotError({ reason: 'missing' }));
    }

    return {
      item,
      icons: drawings.icons,
      pluginActions: actions,
      elements,
      document: drawn.document,
      states: drawn.states satisfies ResolvedStates | undefined,
    };
  });

  /**
   * Takes pictures of a saved page as it would be published now, on the
   * screens Studio previews, and says what to look at in each.
   */
  const takeScreenshots = Effect.fnUntraced(function* (
    projectId: string,
    page: PhotographedPage,
    {
      sizes = sizeClass.options,
      scheme = 'light',
      from = 0,
      item,
      theme: tried,
    }: ScreenshotOptions,
  ) {
    const project = yield* applications.requireApplication(
      projectId,
      'editor.editPages',
    );
    const [part] = page.kind
      ? [page]
      : yield* query(() =>
          db
            .select({ kind: projectParts.kind })
            .from(projectParts)
            .where(
              and(
                eq(projectParts.id, page.partId),
                eq(projectParts.applicationId, projectId),
              ),
            ),
        );

    if (!part?.kind || !isAppPart(part.kind)) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    const chosen = tried ?? (yield* themes.currentTheme(projectId)).theme;
    // The browser has no setting of its own, so the theme gets the colors.
    const theme =
      chosen.colorScheme === 'system'
        ? { ...chosen, colorScheme: scheme }
        : chosen;
    const drawn = yield* drawPage(projectId, page, theme, item);

    yield* count(projectId, project.workspaceId);

    const images = yield* readImages(
      projectId,
      drawn.document,
      page.drafted?.draftId,
    );
    const pageFonts = yield* readFonts(
      project,
      drawnFonts([drawn.document], theme, baseSizeClass(part.kind)),
    );
    const shown = [...new Set(sizes)];
    const taken = yield* browser.photograph({
      html: renderPageAlone({
        name: project.name,
        description: '',
        theme,
        icons: drawn.icons,
        pluginActions: drawn.pluginActions,
        elements: drawn.elements,
        fonts: pageFonts.fonts,
        fontSrc: ({ file }) => pageFonts.addresses.get(file),
        base: baseSizeClass(part.kind),
        page: {
          id: page.id,
          name: page.name,
          slug: '',
          document: drawn.document,
          states: drawn.states,
        },
        images: new Map(images.map(({ id }) => [id, `#${id}`])),
      }),
      images: images.flatMap(({ data, ...image }) =>
        data === undefined ? [] : [{ ...image, data }],
      ),
      screens: shown.map((size) => screens[size]),
      from,
    });
    const omitted = images.filter(({ data }) => data === undefined).length;

    return {
      scheme: theme.colorScheme,
      item: drawn.item,
      note:
        omitted > 0
          ? `${omitted} of the page’s images are gray boxes here, because its images are too large together for a screenshot. They are fine on the site.`
          : undefined,
      screenshots: taken.map(({ data, report }, index) => ({
        size: shown[index],
        width: report.width,
        height: report.height,
        from: report.from,
        to: report.to,
        warnings: describeProblems(report, drawn.document, page.document),
        image: { type: 'image/webp', data },
      })),
    };
  });

  return { takeScreenshots };
});

export class Screenshots extends Context.Service<Screenshots>()(
  '@texivora/backend/Screenshots',
  { make: makeScreenshots },
) {
  static layer = Layer.effect(Screenshots, Screenshots.make);
}
