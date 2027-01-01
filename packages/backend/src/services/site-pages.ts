import {
  closedDraftChanges,
  draftChanges,
  projectAssets,
} from '@texivora/database/schema';
import {
  baseSizeClass,
  collectionFields,
  componentsDocument,
  conditionReadsClock,
  dataPage,
  elementDrawing,
  expandCopies,
  fontFiles,
  type GiveSource,
  type ItemLinks,
  iconDrawing,
  nodeSources,
  type PageData,
  PageDataLimitError,
  type PageDocument,
  type PageVisit,
  PublishedDataError,
  packLicense,
  pageAddressSlug,
  pageAssetIds,
  pageDataColumns,
  pageDataVariables,
  pageDocument,
  pageRoleOf,
  pluginAction,
  projectTheme,
  type RequestPages,
  type ResolvedStates,
  releaseKey,
  releaseSourceKey,
  requiredVariable,
  rolePages,
  type Variable,
  type VariableInput,
  VisibilityUnknownError,
  variablesDocument,
  visitImagesDirectory,
} from '@texivora/kernel';
import {
  renderSite,
  renderVisitedPage,
  siteFontPath,
  siteImagePath,
  siteImagesDirectory,
} from '@texivora/page-renderer';
import {
  describeQuery,
  itemAddressColumn,
  type Query,
  type QueryCollection,
  queryCollections,
  queryNeedsField,
  queryReadsClock,
  readStoredQuery,
} from '@texivora/queries';
import { and, eq, type SQL, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { z } from 'zod';
import { StorageError } from '../errors';
import { Database } from './database';
import type { ConvertedItem } from './field-conversions';
import { parseInput } from './input';
import { maximumItemPages, PublishedQueries } from './published-queries';
import { SiteStorage } from './site-storage';
import { assetKey } from './storage';

const siteImage = z
  .object({ assetId: z.string(), contentType: z.string() })
  .strict();

/** What a release has in its head besides its name and description. */
const siteHeadValues = z
  .object({
    icon: siteImage.optional(),
    image: siteImage.optional(),
    isListed: z.boolean().optional(),
  })
  .strict();

/**
 * What a release that shows live data was made from, so it can be rendered
 * again with the same pages, queries, fields and theme when only its data
 * has changed. Pages hold their copies unexpanded, as they are saved.
 */
export const releaseSource = z
  .object({
    version: z.literal(1),
    name: z.string(),
    description: z.string(),
    head: siteHeadValues.optional(),
    /** The Backend part whose collections its queries read, if any. */
    backendId: z.string().nullable(),
    pages: z.array(
      z
        .object({
          id: z.string(),
          name: z.string(),
          slug: z.string(),
          title: z.string().nullable(),
          description: z.string().nullable(),
          /** Goes with links to it, in place of the image of the site. */
          image: siteImage.optional(),
          document: pageDocument,
        })
        .strict(),
    ),
    components: componentsDocument,
    /** What its icons draw, so a release keeps them when a pack is removed. */
    icons: z.record(z.string(), iconDrawing).optional(),
    iconLicenses: z.array(packLicense).optional(),
    /** The fonts of its text, whose files the release has. */
    fonts: z.array(fontFiles).optional(),
    fontLicenses: z.array(packLicense).optional(),
    /** What the actions of plugins do, so a release keeps them as well. */
    pluginActions: z.record(z.string(), pluginAction).optional(),
    /** What the elements of plugins draw, so later versions change nothing. */
    elements: z.record(z.string(), elementDrawing).optional(),
    theme: projectTheme,
    variables: variablesDocument,
    collections: z.array(
      z
        .object({
          id: z.uuid(),
          name: z.string(),
          slug: z.string(),
          fields: collectionFields,
        })
        .strict(),
    ),
  })
  .strict();

export type ReleaseSource = Omit<
  z.infer<typeof releaseSource>,
  'collections'
> & { collections: QueryCollection[] };

/**
 * The most all item pages of a site hold together. They are drawn and
 * rendered in one Worker, whose memory is limited.
 */
const maximumItemElements = 40_000;
const maximumItemCharacters = 20_000_000;

/** A page about to be drawn, with its copies expanded. */
export type DataPage = {
  id: string;
  name: string;
  document: PageDocument;
  /** The page whose variables it can show, if that is another one. */
  dataOf?: string | undefined;
};

/** One published item of a collection, with what its own pages show. */
export type SiteItem = {
  slug: string;
  title: string;
  data: ReadonlyMap<string, PageData>;
};

/** What a site shows from live items now. */
export type SiteContent = {
  data: ReadonlyMap<string, PageData>;
  /** The items that have pages of their own, by their collection. */
  items: ReadonlyMap<string, readonly SiteItem[]>;
  /**
   * The library images items may bring onto a page when it is visited. They
   * are kept with the release's source; a visit that shows one publishes it.
   */
  images: readonly string[];
};

/** What a visit asks of a page. Publishing has none, so parameters are empty. */
type Visit = Omit<PageVisit, 'pageId'>;

const noParameters: ReadonlyMap<string, string> = new Map();

/**
 * A page as its data shows it, one for each item when it is made for them.
 * Static pages have no states.
 */
export type DrawnPage = {
  pageId: string;
  item?: Pick<SiteItem, 'slug' | 'title'> | undefined;
  document: PageDocument;
  states: ResolvedStates | undefined;
  /** It shows a required row that does not exist, so it is not served. */
  missing: boolean;
};

/** A page as it was drawn, before it is known that it can be served. */
type UncheckedPage = DrawnPage & { tooLarge: boolean; undecided: boolean };

export type LibraryImage = { id: string; contentType: string };

/** The variables and fields a site's pages show data with. */
export type SiteVariables = {
  backendId: string | null;
  /** Adds the items of a draft, to show the app that is in it. */
  draftId?: string | undefined;
  /** What the draft's changes to fields make of the project's items. */
  converted?: readonly ConvertedItem[] | undefined;
  variables: Variable[];
  collections: QueryCollection[];
};

/** Whether a page's elements depend on data or on the time it is rendered. */
function changesWithData(document: PageDocument) {
  return (
    pageDataVariables(document).length > 0 ||
    document.nodes.some(
      (node) =>
        nodeSources(node).length > 0 ||
        node.states?.some((state) => state.kind === 'custom'),
    )
  );
}

/**
 * A variable's query when only the address's search and fixed values fill
 * its inputs. One that reads the path is for the pages of items. Samples are
 * for designing and never published.
 */
function plainQuery({ source }: Variable) {
  return source.type === 'query' &&
    Object.values(source.inputs).every((input) => input.type !== 'path')
    ? source
    : undefined;
}

/**
 * A variable's query when each item's own page knows its inputs: some read
 * the item's address from the path, as `:slug`, and none another part of it.
 */
function itemQuery({ source }: Variable) {
  if (source.type !== 'query') {
    return undefined;
  }

  const inputs = Object.entries(source.inputs);
  const addressed = new Set(
    inputs.flatMap(([name, input]) =>
      input.type === 'path' && input.name === 'slug' ? [name] : [],
    ),
  );

  return addressed.size > 0 &&
    inputs.every(
      ([name, input]) => input.type !== 'path' || addressed.has(name),
    )
    ? { ...source, addressed }
    : undefined;
}

/**
 * A variable's inputs with those of every parameter its query names. One
 * nobody chose a source for reads the search parameter of its own name, as
 * Studio shows it.
 */
function queryInputs(
  inputs: Record<string, VariableInput>,
  query: Query,
  collections: readonly QueryCollection[],
): Record<string, VariableInput> {
  return {
    ...Object.fromEntries(
      describeQuery(query, collections).parameters.map(({ name }) => [
        name,
        { type: 'search' as const, name, sample: '' },
      ]),
    ),
    ...inputs,
  };
}

/**
 * A query's inputs by name, except the item's address: fixed values, and
 * what the search holds, which is empty for a parameter it leaves out.
 */
function inputValues(
  inputs: Record<string, VariableInput>,
  search: ReadonlyMap<string, string>,
) {
  return Object.fromEntries(
    Object.entries(inputs).flatMap(([name, input]) =>
      input.type === 'path'
        ? []
        : [
            [
              name,
              input.type === 'value'
                ? String(input.value)
                : (search.get(input.name) ?? ''),
            ],
          ],
    ),
  );
}

/** The collections these pages are made for each item of, each once. */
export function pagedCollections(pages: readonly { document: PageDocument }[]) {
  return [
    ...new Set(
      pages.flatMap(({ document }) =>
        document.itemsOf ? [document.itemsOf] : [],
      ),
    ),
  ];
}

/** The collections whose live items these pages show, by ID. */
export function liveCollections(
  variables: readonly Variable[],
  collections: readonly QueryCollection[],
  pages: readonly { document: PageDocument }[],
) {
  const paged = pagedCollections(pages);

  return [
    ...new Set([
      ...paged,
      ...variables.flatMap((variable) => {
        const source =
          plainQuery(variable) ??
          (paged.length > 0 ? itemQuery(variable) : undefined);
        const query = readStoredQuery(source?.query ?? null, collections).query;

        return query ? queryCollections(query) : [];
      }),
    ]),
  ];
}

/** The search parameters a variable reads. */
function searchParameters(
  { source }: Variable,
  collections: readonly QueryCollection[],
) {
  if (source.type === 'query') {
    const { query } = readStoredQuery(source.query, collections);

    return query
      ? Object.values(queryInputs(source.inputs, query, collections)).flatMap(
          (input) => (input.type === 'search' ? [input.name] : []),
        )
      : [];
  }

  return source.type === 'parameter' && source.from === 'search'
    ? [source.name]
    : [];
}

/** Whether a variable's rows change with the time alone. */
function readsClock(
  { source }: Variable,
  collections: readonly QueryCollection[],
) {
  const query =
    source.type === 'query' && readStoredQuery(source.query, collections).query;

  return query ? queryReadsClock(query) : false;
}

/**
 * The pages that depend on the visit, with their copies expanded, so the
 * sites Worker renders those when they are visited.
 */
export function visitedPages(
  pages: readonly { id: string; slug: string; document: PageDocument }[],
  { variables, collections }: SiteVariables,
): RequestPages['pages'] {
  return pages.flatMap(({ id, slug, document }) => {
    // Not found and Error answer for other pages, never a visit of their own.
    if (pageRoleOf(slug)) {
      return [];
    }

    const used = new Set(pageDataVariables(document));
    const shown = variables.filter((variable) => used.has(variable.id));
    const parameters = [
      ...new Set(
        shown.flatMap((variable) => searchParameters(variable, collections)),
      ),
    ];
    const clock =
      shown.some((variable) => readsClock(variable, collections)) ||
      document.nodes.some((node) =>
        node.states?.some(
          (state) =>
            state.kind === 'custom' && conditionReadsClock(state.condition),
        ),
      );

    const items = document.itemsOf !== undefined;
    const parent = `${pageAddressSlug(slug)}/`;
    const taken = items
      ? pages.flatMap((page) =>
          page.document.itemsOf === undefined && page.slug.startsWith(parent)
            ? [page.slug.slice(parent.length)]
            : [],
        )
      : [];

    return parameters.length > 0 || clock
      ? [
          {
            id,
            slug,
            items,
            ...(taken.length > 0 && { taken }),
            parameters,
            clock,
          },
        ]
      : [];
  });
}

/**
 * Whether a release's pages use a field of a collection: to show it, to check
 * it, to choose or order their rows, or as the title of an item's own page.
 */
export function releaseUsesField(
  { pages, components, variables: { variables }, collections }: ReleaseSource,
  collectionId: string,
  fieldId: string,
) {
  const titled = collections
    .find(({ id }) => id === collectionId)
    ?.fields.find(({ type }) => type === 'text');

  return pages.some((page) => {
    if (page.document.itemsOf === collectionId && titled?.id === fieldId) {
      return true;
    }

    const document = expandCopies(page.document, components.components);
    const used = new Set(pageDataVariables(document));
    const shown = pageDataColumns(document);

    return variables.some(({ id, source }) => {
      const query =
        used.has(id) &&
        source.type === 'query' &&
        readStoredQuery(source.query, collections).query;

      return (
        query &&
        queryNeedsField(query, collections, fieldId, shown.get(id) ?? new Set())
      );
    });
  });
}

/** The images visitors can see, each once. A missing page shows none. */
export function shownImages(pages: readonly DrawnPage[]) {
  return [
    ...new Set(
      pages.flatMap((page) =>
        page.missing ? [] : pageAssetIds(page.document),
      ),
    ),
  ];
}

/** The images in the heads of a site and its pages, which no page shows. */
export function headImages({
  head,
  pages,
}: Pick<ReleaseSource, 'head' | 'pages'>) {
  return [head?.icon, head?.image, ...pages.map(({ image }) => image)].filter(
    (image) => image !== undefined,
  );
}

/** The files of the fonts of a site, each once. */
export function fontFaces({ fonts = [] }: Pick<ReleaseSource, 'fonts'>) {
  return [
    ...new Map(
      fonts
        .flatMap(({ faces }) => faces)
        .map((face) => [siteFontPath(face), face]),
    ).values(),
  ];
}

/** What every page of a site is rendered with. */
function siteDetails(
  site: Pick<
    ReleaseSource,
    | 'name'
    | 'description'
    | 'head'
    | 'theme'
    | 'icons'
    | 'iconLicenses'
    | 'fonts'
    | 'fontLicenses'
    | 'pluginActions'
    | 'elements'
  >,
) {
  return {
    name: site.name,
    description: site.description,
    head: site.head,
    theme: site.theme,
    icons: new Map(Object.entries(site.icons ?? {})),
    iconLicenses: site.iconLicenses,
    fonts: site.fonts,
    fontLicenses: site.fontLicenses,
    pluginActions: new Map(Object.entries(site.pluginActions ?? {})),
    elements: new Map(Object.entries(site.elements ?? {})),
    // Sites publish web apps, which are designed desktop-first.
    base: baseSizeClass('web'),
  };
}

/** A drawn page with its address and title, which an item has of its own. */
function sitePage(
  site: Pick<ReleaseSource, 'name' | 'pages'>,
  { pageId, item, document, states, missing }: DrawnPage,
) {
  const page = site.pages.find(({ id }) => id === pageId)!;

  return {
    ...page,
    document,
    states,
    missing,
    ...(item && {
      item: item.slug,
      slug: `${pageAddressSlug(page.slug)}/${item.slug}`,
      title: `${item.title || item.slug} · ${page.title || site.name}`,
    }),
  };
}

/** The file that a site serves at an address. */
function servedFile(slug: string) {
  const role = pageRoleOf(slug);

  if (role) {
    return rolePages[role].file;
  }

  return slug ? `${slug}/index.html` : 'index.html';
}

/**
 * The files that show a page: one, or one for each item of a page made for
 * them. It has none while there is nothing for it to show.
 */
export function pageFiles(
  site: Pick<ReleaseSource, 'name' | 'pages'>,
  drawn: readonly DrawnPage[],
  pageId: string,
) {
  return drawn
    .filter((page) => page.pageId === pageId && !page.missing)
    .flatMap((page) => {
      const { slug, name } = sitePage(site, page);

      // A page of its own is served before an item with the same address.
      return site.pages.some((own) => own.slug === slug && own.id !== pageId)
        ? []
        : [
            {
              item: page.item?.slug,
              name: page.item?.title || page.item?.slug || name,
              file: servedFile(slug),
            },
          ];
    });
}

/** A release's files, from its pages as their data shows them. */
export function siteFiles(
  site: Pick<
    ReleaseSource,
    | 'name'
    | 'description'
    | 'head'
    | 'pages'
    | 'theme'
    | 'icons'
    | 'iconLicenses'
    | 'fonts'
    | 'fontLicenses'
    | 'pluginActions'
    | 'elements'
  >,
  drawn: readonly DrawnPage[],
  images: readonly LibraryImage[],
) {
  return renderSite({
    ...siteDetails(site),
    images: images.map((image) => ({
      assetId: image.id,
      contentType: image.contentType,
    })),
    pages: drawn.map((page) => sitePage(site, page)),
  });
}

/**
 * Reads a site's data and draws its pages with it. Publishing uses it, and
 * so does the sites Worker for pages that depend on the visitor's request.
 */
const makeSitePages = Effect.gen(function* () {
  const { db, query: run } = yield* Database;
  const queries = yield* PublishedQueries;
  const storage = yield* SiteStorage;

  /**
   * The published items with pages of their own, and what the variables of
   * those pages hold for each. A variable the page's address does not fill
   * is left to `readData`.
   */
  const readItems = Effect.fnUntraced(function* (
    projectId: string,
    { backendId, draftId, converted, variables, collections }: SiteVariables,
    pages: readonly { document: PageDocument }[],
    { item, search }: Visit,
  ) {
    const items = new Map<string, SiteItem[]>();

    if (!backendId) {
      return items;
    }

    const from = { projectId, backendId, draftId, converted };

    for (const collectionId of pagedCollections(pages)) {
      const collection = collections.find(({ id }) => id === collectionId);

      if (!collection) {
        continue;
      }

      const published = yield* queries.publishedAddresses(from, collection);

      if (published.length > maximumItemPages) {
        return yield* Effect.fail(
          new PublishedDataError({
            variable: collection.name,
            problem: 'A page for each item works for up to 1,000 items.',
          }),
        );
      }

      // A visit is to the page of one item.
      const listed = published.filter(
        ({ slug }) => item === undefined || slug === item,
      );
      const data = new Map(
        listed.map(({ slug }) => [slug, new Map<string, PageData>()]),
      );
      const used = new Set(
        pages.flatMap(({ document }) =>
          document.itemsOf === collectionId ? pageDataVariables(document) : [],
        ),
      );

      for (const variable of variables.filter(({ id }) => used.has(id))) {
        const { source } = variable;
        const addressed = itemQuery(variable);

        if (
          source.type === 'parameter' &&
          source.from === 'path' &&
          source.name === 'slug'
        ) {
          for (const [slug, held] of data) {
            held.set(variable.id, {
              status: 'ready',
              shape: 'one',
              columns: [{ key: 'value', type: 'text' }],
              rows: [[slug]],
            });
          }
        }

        if (!addressed || listed.length === 0) {
          continue;
        }

        const { query, problem } = readStoredQuery(
          addressed.query,
          collections,
        );
        const result = query
          ? yield* queries.publishedRowsForItems(
              from,
              query,
              collections,
              inputValues(
                queryInputs(addressed.inputs, query, collections),
                search,
              ),
              addressed.addressed,
              listed.map(({ slug }) => slug),
            )
          : { status: 'failed' as const, message: problem.message };

        if (result.status === 'failed') {
          return yield* Effect.fail(
            new PublishedDataError({
              variable: variable.name,
              problem: result.message,
            }),
          );
        }

        const required = requiredVariable(variable, result.shape);

        for (const [slug, held] of data) {
          held.set(variable.id, {
            status: 'ready',
            shape: result.shape,
            columns: result.columns,
            rows: result.rows.get(slug) ?? [],
            required,
          });
        }
      }

      items.set(
        collectionId,
        listed.map((item) => ({ ...item, data: data.get(item.slug)! })),
      );
    }

    return items;
  });

  /**
   * The images items hold that a visit may bring onto a page: those of every
   * collection read by a query that depends on the visit.
   */
  const visitedImages = Effect.fnUntraced(function* (
    projectId: string,
    { backendId, draftId, converted, variables, collections }: SiteVariables,
  ) {
    if (!backendId) {
      return [];
    }

    const read = new Set(
      variables.flatMap((variable) => {
        const query =
          variable.source.type === 'query' &&
          readStoredQuery(variable.source.query, collections).query;

        return query &&
          (searchParameters(variable, collections).length > 0 ||
            readsClock(variable, collections))
          ? queryCollections(query)
          : [];
      }),
    );

    return yield* queries.publishedImages(
      { projectId, backendId, draftId, converted },
      collections.flatMap(({ id, fields }) =>
        read.has(id)
          ? fields.flatMap((field) => (field.type === 'image' ? field.id : []))
          : [],
      ),
    );
  });

  /**
   * What the variables hold on a published site now, for a visit or for
   * publishing, where the search is empty. One that reads the path is left
   * out, except on the pages made for each item, whose addresses are known.
   * A query that fails refuses a release, and is in error for a visit.
   */
  const readData = Effect.fnUntraced(function* (
    projectId: string,
    siteVariables: SiteVariables,
    pages: readonly { document: PageDocument }[],
    visit?: Visit,
  ) {
    const search = visit?.search ?? noParameters;
    const { backendId, draftId, converted, variables, collections } =
      siteVariables;
    const data = new Map<string, PageData>();

    for (const variable of variables) {
      const { source } = variable;
      const known = plainQuery(variable);

      if (source.type === 'value') {
        data.set(variable.id, {
          status: 'ready',
          shape: 'one',
          columns: [
            {
              key: 'value',
              type:
                typeof source.value === 'string' ? 'text' : typeof source.value,
            },
          ],
          rows: [[source.value]],
        });
      }

      if (source.type === 'parameter' && source.from === 'search') {
        data.set(variable.id, {
          status: 'ready',
          shape: 'one',
          columns: [{ key: 'value', type: 'text' }],
          rows: [[search.get(source.name) ?? null]],
        });
      }

      if (!known || !backendId) {
        continue;
      }

      const { query, problem } = readStoredQuery(known.query, collections);
      const result = query
        ? yield* queries.publishedRows(
            { projectId, backendId, draftId, converted },
            query,
            collections,
            inputValues(queryInputs(known.inputs, query, collections), search),
          )
        : { status: 'failed' as const, message: problem.message };

      if (result.status === 'failed' && visit) {
        data.set(variable.id, {
          status: 'error',
          shape: 'list',
          columns: [],
          rows: [],
        });

        continue;
      }

      if (result.status === 'failed') {
        return yield* Effect.fail(
          new PublishedDataError({
            variable: variable.name,
            problem: result.message,
          }),
        );
      }

      data.set(variable.id, {
        ...result,
        required: requiredVariable(variable, result.shape),
      });
    }

    return {
      data,
      items: yield* readItems(
        projectId,
        siteVariables,
        pages,
        visit ?? { search },
      ),
      images: visit ? [] : yield* visitedImages(projectId, siteVariables),
    } satisfies SiteContent;
  });

  /**
   * Every page as the data shows it, those made for items once for each.
   * `linked` are the pages they can link to, when they are not all drawn.
   */
  const drawPages = Effect.fnUntraced(function* (
    pages: readonly DataPage[],
    { variables, collections }: SiteVariables,
    { data, items }: SiteContent,
    linked: readonly { id: string; document: PageDocument }[] = pages,
    /** Asks plugins for values. The Worker of sites has none to ask. */
    give?: GiveSource,
  ) {
    const links: ItemLinks = {
      pages: new Map(
        linked.flatMap(({ id, document }) =>
          document.itemsOf ? [[id, document.itemsOf] as const] : [],
        ),
      ),
      variables: new Map(
        variables.flatMap(({ id, source }) => {
          const query =
            source.type === 'query'
              ? readStoredQuery(source.query, collections).query
              : null;
          const address = query && itemAddressColumn(query, collections);

          return address ? [[id, address] as const] : [];
        }),
      ),
    };
    // What item pages hold together, since they are all rendered at once.
    let elements = 0;
    let characters = 0;
    const drawn = pages.flatMap(({ id: pageId, document }): UncheckedPage[] => {
      const { itemsOf } = document;

      if (itemsOf) {
        const itemPages: UncheckedPage[] = [];

        for (const item of items.get(itemsOf) ?? []) {
          const page = dataPage(
            document,
            new Map([...data, ...item.data]),
            undefined,
            { ...links, item: { collection: itemsOf, slug: item.slug } },
            give,
          );
          elements += page.document.nodes.length;
          characters += JSON.stringify(page.document).length;
          const tooLarge =
            page.tooLarge ||
            elements > maximumItemElements ||
            characters > maximumItemCharacters;
          itemPages.push({ pageId, item, ...page, tooLarge });

          // Publishing is refused, so the rest are not drawn.
          if (tooLarge) {
            break;
          }
        }

        return itemPages;
      }

      return [
        changesWithData(document)
          ? { pageId, ...dataPage(document, data, undefined, links, give) }
          : {
              pageId,
              document,
              states: undefined,
              missing: false,
              tooLarge: false,
              undecided: false,
            },
      ];
    });
    const large = pages.filter(({ id }) =>
      drawn.some((page) => page.pageId === id && page.tooLarge),
    );

    if (large.length > 0) {
      return yield* Effect.fail(
        new PageDataLimitError({ pages: large.map((page) => page.name) }),
      );
    }

    const undecided = pages.filter(({ id }) =>
      drawn.some((page) => page.pageId === id && page.undecided),
    );

    if (undecided.length > 0) {
      return yield* Effect.fail(
        new VisibilityUnknownError({
          pages: undecided.map((page) => page.name),
        }),
      );
    }

    return drawn satisfies DrawnPage[];
  });

  /**
   * What is stored of images in the library, and in a draft with `draftId`,
   * for its own preview.
   */
  const libraryImages = (
    projectId: string,
    ids: readonly string[],
    draftId?: string,
  ) =>
    run(() => {
      const wanted = sql`(SELECT value FROM json_each(${JSON.stringify(ids)}))`;
      const saved = db
        .select({
          id: projectAssets.id,
          key: projectAssets.key,
          contentType: projectAssets.contentType,
          size: projectAssets.size,
          deletedAt: projectAssets.deletedAt,
        })
        .from(projectAssets)
        .where(
          and(
            eq(projectAssets.applicationId, projectId),
            sql`${projectAssets.id} IN ${wanted}`,
          ),
        );

      const drafted = (
        table: typeof draftChanges | typeof closedDraftChanges,
        ofDraft: SQL,
      ) =>
        db
          .select({
            id: table.resourceId,
            key: sql<string>`${assetKey(projectId, '')} || ${table.resourceId}`,
            contentType: sql<string>`${table.document} ->> '$.contentType'`,
            size: sql<number>`${table.document} ->> '$.size'`,
            deletedAt: sql<null>`NULL`,
          })
          .from(table)
          .where(
            and(
              ofDraft,
              eq(table.kind, 'image'),
              sql`${table.resourceId} IN ${wanted}`,
            ),
          );

      return draftId
        ? saved
            .unionAll(drafted(draftChanges, eq(draftChanges.draftId, draftId)))
            .unionAll(
              drafted(
                closedDraftChanges,
                eq(closedDraftChanges.closedId, draftId),
              ),
            )
        : saved;
    });

  const readSource = Effect.fnUntraced(function* (
    projectId: string,
    releaseId: string,
  ) {
    const bytes = yield* storage.bytes(releaseSourceKey(projectId, releaseId));

    if (!bytes) {
      return yield* Effect.fail(new StorageError(undefined));
    }

    return yield* parseInput(
      releaseSource,
      JSON.parse(new TextDecoder().decode(bytes)),
    );
  });

  /**
   * Where a visited page's images are served from, by their IDs. One the
   * release's files do not hold is published now from those kept with its
   * source, so visitors can fetch only what some page has shown.
   */
  const visitImages = Effect.fnUntraced(function* (
    projectId: string,
    releaseId: string,
    dataName: string,
    ids: readonly string[],
  ) {
    if (ids.length === 0) {
      return new Map<string, string>();
    }

    const prefix = releaseKey(projectId, releaseId, '');
    const directory = `${visitImagesDirectory}${dataName}/`;
    const assets = yield* libraryImages(projectId, ids);
    const [files, visited] = yield* Effect.all(
      [
        storage.list(`${prefix}${siteImagesDirectory}`),
        storage.list(`${prefix}${directory}`),
      ],
      { concurrency: 2 },
    );
    const served = yield* Effect.forEach(
      assets,
      ({ id, contentType }) =>
        Effect.gen(function* () {
          const image = { assetId: id, contentType };
          const file = siteImagePath(image);

          if (files.has(`${prefix}${file}`)) {
            return [[id, `/${file}`] as const];
          }

          const path = siteImagePath(image, directory);

          if (!visited.has(`${prefix}${path}`)) {
            const bytes = yield* storage.bytes(
              releaseSourceKey(projectId, releaseId, `images/${id}`),
            );

            if (!bytes) {
              return [];
            }

            yield* storage.put(`${prefix}${path}`, bytes, contentType);
          }

          return [[id, `/${path}`] as const];
        }),
      { concurrency: 4 },
    );

    return new Map(served.flat());
  });

  /**
   * One page of a live release as a visit asks for it. It runs only the
   * queries the release holds, for the project it belongs to, and takes from
   * the visit nothing but the values of parameters those queries name.
   */
  const renderVisit = Effect.fnUntraced(function* (
    projectId: string,
    releaseId: string,
    visit: PageVisit,
    /** The name of the data it is rendered from. */
    dataName: string,
  ) {
    const source = yield* readSource(projectId, releaseId);
    const saved = source.pages.find(({ id }) => id === visit.pageId);

    if (!saved) {
      return { status: 'missing' as const };
    }

    const page = {
      ...saved,
      document: expandCopies(saved.document, source.components.components),
    };
    const used = new Set(pageDataVariables(page.document));
    const siteVariables = {
      backendId: source.backendId,
      variables: source.variables.variables.filter(({ id }) => used.has(id)),
      collections: source.collections,
    } satisfies SiteVariables;
    const content = yield* readData(projectId, siteVariables, [page], visit);
    const [drawn] = yield* drawPages(
      [page],
      siteVariables,
      content,
      source.pages,
    );

    if (drawn?.states?.fallback === 'error') {
      return { status: 'failed' as const };
    }

    if (!drawn || drawn.missing) {
      return { status: 'missing' as const };
    }

    const images = yield* visitImages(
      projectId,
      releaseId,
      dataName,
      shownImages([drawn]),
    );
    const slugs = new Map(source.pages.map(({ id, slug }) => [id, slug]));

    return {
      status: 'ready' as const,
      ...renderVisitedPage({
        ...siteDetails(source),
        images,
        page: sitePage(source, drawn),
        slugOf: (pageId, item) => {
          const slug = slugs.get(pageId);

          return item && slug ? `${pageAddressSlug(slug)}/${item}` : slug;
        },
      }),
    };
  });

  return { readData, drawPages, libraryImages, readSource, renderVisit };
});

/** Data as text, to tell whether pages show what it is now. */
export function dataKey({ data, items, images }: SiteContent) {
  return JSON.stringify([
    [...data],
    images,
    [...items].map(([collection, list]) => [
      collection,
      list.map((item) => [item.slug, item.title, [...item.data]]),
    ]),
  ]);
}

export class SitePages extends Context.Service<SitePages>()(
  '@texivora/backend/SitePages',
  { make: makeSitePages },
) {
  static layer = Layer.effect(SitePages, SitePages.make);
}
