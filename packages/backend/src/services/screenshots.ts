import { Buffer } from 'node:buffer';
import { auditEvents, projectParts } from '@texivora/database/schema';
import {
  AccessDeniedError,
  baseSizeClass,
  expandCopies,
  IconMissingError,
  iconKey,
  isAppPart,
  missingTokens,
  type PageDocument,
  type ProjectTheme,
  pageAssetIds,
  pageFrames,
  pageIcons,
  type ResolvedStates,
  ScreenshotError,
  type SizeClass,
  type ThemeScheme,
  ThemeTokenMissingError,
} from '@texivora/kernel';
import { and, eq, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { PageBrowser } from '../screenshots/browser';
import { type ScreenshotImage, screenshotPage } from '../screenshots/page';
import { describeProblems } from '../screenshots/report';
import { Actor } from './actor';
import { Applications } from './applications';
import { Components } from './components';
import { Database } from './database';
import { Execution } from './execution';
import { Icons } from './icons';
import { hasProjectPermission } from './ownership';
import { PublishedQueries } from './published-queries';
import { SiteData } from './site-data';
import { SitePages, type SiteVariables } from './site-pages';
import { Storage } from './storage';
import { Themes } from './themes';

const hour = 60 * 60 * 1000;
/** How many screenshots can be taken in an hour, in all workspaces of an owner. */
const screenshotsPerHour = 60;
/**
 * The most a page's images hold together. They are in memory several times
 * while a screenshot is taken.
 */
const maximumImageBytes = 8 * 1024 * 1024;

/** The screens a page is shown on, as Studio previews them. */
const screens = {
  compact: { ...pageFrames.phone, mobile: true },
  medium: { ...pageFrames.tablet, mobile: true },
  expanded: { ...pageFrames.laptop, mobile: false },
} as const satisfies Record<SizeClass, unknown>;

/** A saved page, as its designer can read it. */
export type PhotographedPage = {
  id: string;
  partId: string;
  name: string;
  title: string;
  description: string;
  document: PageDocument;
};

export type ScreenshotOptions = {
  size: SizeClass;
  /** Which colors to use, for a theme that follows the visitor's device. */
  scheme?: ThemeScheme | undefined;
  /** Where the screenshot starts, in pixels from the top of the page. */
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
  const icons = yield* Icons;
  const siteData = yield* SiteData;
  const sitePages = yield* SitePages;
  const queries = yield* PublishedQueries;
  const storage = yield* Storage;
  const browser = yield* PageBrowser;

  /** Counts a screenshot, which is what the limit reads. */
  const count = Effect.fnUntraced(function* (
    projectId: string,
    workspaceId: string,
  ) {
    const actor = yield* Actor;
    const operation = 'page.photographed';
    const workspaces = sql`SELECT w.id FROM workspaces w WHERE w.owner_id = (SELECT owner_id FROM workspaces WHERE id = ${workspaceId})`;

    yield* commit(
      sql`${hasProjectPermission(actor.id, projectId, 'design')} AND (SELECT count(*) FROM audit_events e WHERE e.workspace_id IN (${workspaces}) AND e.created_at > ${Date.now() - hour} AND e.operation = ${operation}) < ${screenshotsPerHour}`,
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
    { backendId, collections }: SiteVariables,
    wanted: string | undefined,
  ) {
    const collection = collections.find(({ id }) => id === itemsOf);

    if (!itemsOf) {
      return undefined;
    }

    const published =
      collection && backendId
        ? yield* queries.publishedAddresses(projectId, backendId, collection)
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
  ) {
    const assets = yield* sitePages.libraryImages(projectId, [
      ...new Set(pageAssetIds(document)),
    ]);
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
          file: bytes
            ? {
                type: contentType,
                data: Buffer.from(bytes).toString('base64'),
              }
            : undefined,
        } satisfies ScreenshotImage;
      }),
    );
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
    const document = expandCopies(page.document, saved.components.components);

    if (missingTokens(document, theme).length > 0) {
      return yield* Effect.fail(new ThemeTokenMissingError({ pages: [name] }));
    }

    const drawings = yield* icons.drawings(projectId, pageIcons(document));

    if (
      pageIcons(document).some((icon) => !drawings.icons.has(iconKey(icon)))
    ) {
      return yield* Effect.fail(new IconMissingError({ pages: [name] }));
    }

    const pages = [{ id, name, document }];
    const variables = yield* siteData.pagesVariables(projectId, partId, pages);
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
      document: drawn.document,
      states: drawn.states satisfies ResolvedStates | undefined,
    };
  });

  /**
   * Takes a picture of a saved page as it would be published now, on one of
   * the screens Studio previews, and says what to look at in it.
   */
  const takeScreenshot = Effect.fnUntraced(function* (
    projectId: string,
    page: PhotographedPage,
    { size, scheme = 'light', from = 0, item, theme: tried }: ScreenshotOptions,
  ) {
    const project = yield* applications.requireApplication(projectId, 'design');
    const [part] = yield* query(() =>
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

    if (!part || !isAppPart(part.kind)) {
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

    const images = yield* readImages(projectId, drawn.document);
    const { image, report } = yield* browser.photograph(
      screenshotPage({
        name: project.name,
        description: '',
        theme,
        icons: drawn.icons,
        base: baseSizeClass(part.kind),
        page: {
          id: page.id,
          name: page.name,
          slug: '',
          title: page.title,
          document: drawn.document,
          states: drawn.states,
        },
        images,
        from,
      }),
      screens[size],
    );
    const omitted = images.filter(({ file }) => !file).length;

    return {
      size,
      scheme: theme.colorScheme,
      item: drawn.item,
      width: report.width,
      height: report.height,
      from: report.from,
      to: report.to,
      warnings: [
        ...describeProblems(report, drawn.document, page.document),
        ...(omitted > 0
          ? [
              `${omitted} of the page’s images are gray boxes here, because its images are too large together for a screenshot. They are fine on the site.`,
            ]
          : []),
      ],
      image,
    };
  });

  return { takeScreenshot };
});

export class Screenshots extends Context.Service<Screenshots>()(
  '@texivora/backend/Screenshots',
  { make: makeScreenshots },
) {
  static layer = Layer.effect(Screenshots, Screenshots.make);
}
