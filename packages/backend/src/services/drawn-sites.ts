import {
  AccessDeniedError,
  assignSlugs,
  baseSizeClass,
  drawnFonts,
  elementSources,
  expandCopies,
  homePageId,
  IconMissingError,
  InvalidPageLinkError,
  iconKey,
  missingTokens,
  needsPlugins,
  nodeActions,
  type PageDocument,
  PluginActionMissingError,
  PluginElementMissingError,
  PluginElementVisitError,
  pageIcons,
  pageRoleOf,
  ThemeTokenMissingError,
  usedPluginActions,
} from '@texivora/kernel';
import { Context, Effect, Layer } from 'effect';
import { Components } from './components';
import { joinedComponents } from './draft-components';
import type { Drafted } from './draft-records';
import { Fonts } from './fonts';
import { Icons } from './icons';
import {
  canDrawElements,
  withDrawings,
  withoutElementData,
} from './page-elements';
import { PluginActions } from './plugin-actions';
import { shownPageName } from './saved-pages';
import { SiteData } from './site-data';
import { SiteHeads } from './site-heads';
import { visitedPages } from './site-pages';
import { answerAges } from './source-answers';
import { Themes } from './themes';
import { Variables } from './variables';

/** A page of an app about to be drawn, with the address it was given. */
export type UndrawnPage = {
  id: string;
  name: string;
  slug: string | null;
  document: PageDocument;
  /** The page whose variables it can show, if that is another one. */
  dataOf?: string | undefined;
  /** Whether who asks can't see it, so that nothing tells them its name. */
  hidden?: boolean | undefined;
};

/** A page as an app serves it: home is at the site's own address. */
function servedDocument(
  { id, document }: Pick<UndrawnPage, 'id' | 'document'>,
  homeId: string | undefined,
): PageDocument {
  const { itemsOf: _, ...single } = document;

  return id === homeId ? single : document;
}

/** The app's first page that has no other task. */
export function homeOf(
  rows: readonly Pick<UndrawnPage, 'id' | 'slug'>[],
  partId: string,
) {
  return homePageId(
    rows.filter((row) => !pageRoleOf(row.slug)),
    partId,
  );
}

/**
 * The pages of an app with the address that publishing gives each of them.
 * They come in the order they were made.
 */
export function addressedPages<
  Page extends Pick<UndrawnPage, 'id' | 'name' | 'slug' | 'document'>,
>(
  rows: readonly Page[],
  partId: string,
  collections: readonly { id: string; slug: string }[],
) {
  const homeId = homeOf(rows, partId);

  return assignSlugs(
    rows.map((row) => {
      const { itemsOf } = servedDocument(row, homeId);

      return {
        ...row,
        itemsName:
          itemsOf &&
          (collections.find(({ id }) => id === itemsOf)?.slug ?? row.name),
      };
    }),
    homeId,
  );
}

const makeDrawnSites = Effect.gen(function* () {
  const themes = yield* Themes;
  const iconsService = yield* Icons;
  const pluginActions = yield* PluginActions;
  const componentsService = yield* Components;
  const siteData = yield* SiteData;
  const siteHeads = yield* SiteHeads;
  const fontsService = yield* Fonts;
  const variablesService = yield* Variables;

  /**
   * An app's pages as its site shows them now, with the project's saved
   * theme, components and live items. `rows` are all of its pages, in the
   * order they were made, and `drafted` what only a draft of it has for them
   * to use. It writes nothing.
   */
  const drawSite = Effect.fnUntraced(function* (
    project: {
      id: string;
      workspaceId: string;
      name: string;
      description: string;
    },
    partId: string,
    rows: readonly UndrawnPage[],
    drafted?: Drafted,
  ) {
    const homeId = homeOf(rows, partId);

    if (!homeId) {
      return yield* Effect.fail(new AccessDeniedError(undefined));
    }

    const savedDocuments = rows.map((row) => servedDocument(row, homeId));
    const itemCollections = savedDocuments.some(({ itemsOf }) => itemsOf)
      ? (yield* variablesService.backendCollections(project.id, drafted))
          .collections
      : [];
    const pages = addressedPages(rows, partId, itemCollections);
    // Copies publish as their components' main designs, as saved now.
    const saved = yield* componentsService.currentComponents(project.id);
    const components = joinedComponents(
      saved.components.components,
      drafted?.components,
      drafted?.removed,
    );
    const documents = savedDocuments.map((document) =>
      expandCopies(document, components),
    );
    const ids = new Set(pages.map((page) => page.id));
    const deadLink = documents.some((document) =>
      document.nodes
        .flatMap(nodeActions)
        .some(
          (action) => action.type === 'navigate' && !ids.has(action.pageId),
        ),
    );

    if (deadLink) {
      return yield* Effect.fail(new InvalidPageLinkError(undefined));
    }

    // The saved theme, never one that is proposed. Deleting a used token is
    // refused, so a missing one comes from a page saved while it changed.
    const { revision: themeRevision, theme: savedTheme } =
      yield* themes.currentTheme(project.id);
    const theme = drafted?.theme ?? savedTheme;

    const unresolved = pages.filter(
      (_, index) => missingTokens(documents[index]!, theme).length > 0,
    );

    if (unresolved.length > 0) {
      return yield* Effect.fail(
        new ThemeTokenMissingError({
          pages: unresolved.map(shownPageName),
        }),
      );
    }

    const { icons, licenses } = yield* iconsService.drawings(
      project.id,
      documents.flatMap(pageIcons),
    );
    const iconless = pages.filter((_, index) =>
      pageIcons(documents[index]!).some((icon) => !icons.has(iconKey(icon))),
    );

    if (iconless.length > 0) {
      return yield* Effect.fail(
        new IconMissingError({ pages: iconless.map(shownPageName) }),
      );
    }

    const {
      fonts,
      licenses: fontLicenses,
      answer: fontAnswer,
    } = yield* fontsService.filesOf(
      project,
      // Only web apps are published, and they are designed for desktops.
      drawnFonts(documents, theme, baseSizeClass('web')),
    );
    const actions = yield* pluginActions.readActions(project.id, documents);
    const actionless = pages.filter((_, index) =>
      usedPluginActions(documents[index]!).some((key) => !actions.has(key)),
    );

    if (actionless.length > 0) {
      return yield* Effect.fail(
        new PluginActionMissingError({
          pages: actionless.map(shownPageName),
        }),
      );
    }

    const undrawn = pages.filter(
      (_, index) => !canDrawElements(documents[index]!),
    );

    if (undrawn.length > 0) {
      return yield* Effect.fail(
        new PluginElementMissingError({ pages: undrawn.map(shownPageName) }),
      );
    }

    // What the pages show from the project's published live items now.
    const dataPages = pages.map((page, index) => ({
      id: page.id,
      // Only what goes wrong with one names it.
      name: shownPageName(page),
      document: documents[index]!,
      dataOf: page.dataOf,
    }));
    const siteVariables = yield* siteData.pagesVariables(
      project.id,
      partId,
      dataPages,
      drafted,
    );
    const visited = new Set(
      visitedPages(
        dataPages.map((page, index) => ({
          ...page,
          slug: pages[index]!.assigned,
        })),
        siteVariables,
      ).map(({ id }) => id),
    );
    const unknown = dataPages.filter(
      ({ id, document }) =>
        visited.has(id) &&
        document.nodes.some(
          (node) => elementSources(node).length > 0 || needsPlugins(node),
        ),
    );

    if (unknown.length > 0) {
      return yield* Effect.fail(
        new PluginElementVisitError({ pages: unknown.map(({ name }) => name) }),
      );
    }

    const content = yield* siteData.readData(
      project.id,
      siteVariables,
      dataPages,
    );
    const drawn = yield* siteData.drawPages(
      project.id,
      dataPages,
      siteVariables,
      content,
      answerAges.recent,
    );
    const {
      answer,
      pages: heads,
      ...described
    } = yield* siteHeads.describe(project, partId, pages);
    const site = {
      ...described,
      pages: pages.map((page, index) => {
        const {
          title = null,
          description = null,
          image,
        } = heads.get(page.id) ?? {};

        return {
          id: page.id,
          name: page.name,
          slug: page.assigned,
          document: savedDocuments[index]!,
          title,
          description,
          ...(image && { image }),
        };
      }),
      theme,
      ...(icons.size > 0 && {
        icons: Object.fromEntries(icons),
        iconLicenses: licenses,
      }),
      ...(fonts.length > 0 && { fonts, fontLicenses }),
      ...(actions.size > 0 && {
        pluginActions: Object.fromEntries(actions),
      }),
    };

    return {
      // Elements without data can also show for the first time on a visit.
      site: withDrawings(site, [
        ...drawn,
        ...dataPages.map(withoutElementData),
      ]),
      drawn,
      headAnswer: answer,
      fontAnswer,
      pages,
      documents,
      dataPages,
      siteVariables,
      content,
      components: saved,
      themeRevision,
    };
  });

  return { drawSite };
});

export class DrawnSites extends Context.Service<DrawnSites>()(
  '@texivora/backend/DrawnSites',
  { make: makeDrawnSites },
) {
  static layer = Layer.effect(DrawnSites, DrawnSites.make);
}
