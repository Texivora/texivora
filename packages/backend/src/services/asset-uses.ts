import {
  collectionItems,
  draftChanges,
  drafts,
  partTargets,
  projectAssets,
  projectCollections,
  projectPages,
  projectParts,
  projectVariables,
  variableRevisions,
} from '@texivora/database/schema';
import {
  type Component,
  componentReaches,
  expandCopies,
  type ItemEnvironment,
  pageAssetIds,
  releaseKey,
  releaseSourceKey,
} from '@texivora/kernel';
import { siteImagesDirectory } from '@texivora/page-renderer';
import {
  and,
  asc,
  eq,
  getTableColumns,
  inArray,
  isNotNull,
  isNull,
  type SQL,
  type SQLWrapper,
  sql,
} from 'drizzle-orm';
import { Effect } from 'effect';
import { Actor } from './actor';
import { Checkpoint } from './checkpoint';
import { storedTitle } from './collections';
import { Database } from './database';
import { draftedAppName } from './draft-records';
import { readHidden, seesPage } from './hidden-content';
import { IncludedServers } from './included-servers';
import { settingImages } from './page-settings';
import { installedIn } from './plugin-questions';
import { savedComponents } from './saved-components';
import { mentions, pageNames, savedPages } from './saved-pages';
import { SiteHeads } from './site-heads';
import { SiteStorage } from './site-storage';

/** A place in a project that uses an image of its library. */
export type AssetUse =
  | {
      kind: 'page';
      pageId: string;
      page: string;
      app: string | null;
      partId: string;
      archived: boolean;
    }
  | {
      kind: 'component';
      componentId: string;
      component: string;
      /** A page whose editor can open it, if there is one. */
      openIn: { partId: string; pageId: string } | null;
    }
  | {
      kind: 'item';
      itemId: string;
      item: string;
      collectionId: string;
      collection: string;
      environment: ItemEnvironment;
      /**
       * Where the item has it: in what people edit, only in what sites still
       * show, or only in a field that was removed and can be restored.
       */
      heldBy: 'values' | 'published' | 'removed-field';
      /** Nobody can open the data of an archived Backend. */
      archived: boolean;
    }
  | { kind: 'variable'; variableId: string; variable: string }
  | { kind: 'draft'; draftId: string; draft: string }
  /** What a plugin shows for a whole site, such as its icon. */
  | {
      kind: 'site';
      plugin: string;
      partId: string;
      app: string;
      archived: boolean;
    }
  /** What a plugin keeps for itself. */
  | { kind: 'plugin'; plugin: string }
  /** A published site that shows it, though nothing saved does any more. */
  | { kind: 'release'; partId: string; app: string };

export type FoundUse = AssetUse & {
  assetId: string;
  /** Whether it is somewhere that whoever asks can't see. */
  hidden: boolean;
};

const uuid = /[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}/g;

/**
 * Every ID in a document. Looking at all of them, rather than where images are
 * known to be, never misses one that a document keeps in a new way.
 */
function idsIn(document: unknown) {
  return new Set(JSON.stringify(document).match(uuid));
}

/** Matches the images in the library of a project. */
function inLibrary(projectId: string) {
  return sql`${projectAssets.applicationId} = ${projectId} AND ${projectAssets.deletedAt} IS NULL`;
}

/**
 * Joins the images that a JSON document names. `CROSS JOIN` keeps the order,
 * so each value looks for its image rather than each image for its values.
 */
function imagesIn(document: SQLWrapper) {
  return sql`CROSS JOIN json_tree(${document}) AS named CROSS JOIN ${projectAssets} ON ${projectAssets.id} = named.value AND named.type = 'text'`;
}

/** The saved pages that show images, also through copies of components. */
const pageUses = Effect.fnUntraced(function* (
  projectId: string,
  components: readonly Component[],
) {
  const pages = yield* savedPages(
    projectId,
    sql`(${mentions('"assetId"')} OR ${mentions('"type":"component"')} OR ${mentions('"settings"')})`,
  );

  return pages.flatMap(({ document, ...page }): FoundUse[] =>
    [
      ...new Set([
        ...idsIn(document),
        ...pageAssetIds(expandCopies(document, components)),
        ...settingImages(document),
      ]),
    ].map((assetId) => ({ kind: 'page', assetId, ...page })),
  );
});

/** The components that have images in their design or as a default. */
const componentUses = Effect.fnUntraced(function* (
  projectId: string,
  components: readonly Component[],
) {
  const { db, query } = yield* Database;

  if (components.length === 0) {
    return [];
  }

  const hidden = yield* readHidden(projectId);
  const pages = yield* query(() =>
    db
      .select({
        pageId: projectPages.id,
        partId: sql<string>`coalesce(${projectPages.partId}, ${projectId})`,
      })
      .from(projectPages)
      .leftJoin(projectParts, eq(projectParts.id, projectPages.partId))
      .where(
        and(
          eq(projectPages.applicationId, projectId),
          isNull(projectPages.deletedAt),
          isNull(projectParts.archivedAt),
          seesPage(hidden, sql`${projectPages.id}`),
        ),
      )
      .orderBy(asc(projectPages.createdAt), asc(projectPages.id)),
  );

  return components.flatMap((component): FoundUse[] =>
    [...idsIn([component.design, component.props])].map((assetId) => ({
      kind: 'component',
      assetId,
      componentId: component.id,
      component: component.name,
      openIn:
        pages.find(({ partId }) => componentReaches(component, partId)) ?? null,
      hidden: false,
    })),
  );
});

const itemWithCollection = sql`FROM ${projectCollections} CROSS JOIN ${projectParts} ON ${projectParts.id} = ${projectCollections.partId} CROSS JOIN ${collectionItems} ON ${collectionItems.collectionId} = ${projectCollections.id} AND ${collectionItems.deletedAt} IS NULL`;
// Both versions of the item, as one document.
const itemValues = sql`json_array(json(${collectionItems.draft}), json(coalesce(${collectionItems.published}, 'null')))`;
const isActiveItemField = sql`EXISTS (SELECT 1 FROM json_each(${projectCollections.fields}) AS active WHERE instr(named.fullkey, active.value ->> '$.id') > 0)`;

function activeCollections(projectId: string) {
  return sql`${projectCollections.applicationId} = ${projectId} AND ${projectCollections.deletedAt} IS NULL`;
}

/** Checked in the same commit that retires the asset. */
export function itemUsesAsset(projectId: string, assetId: string) {
  return sql`EXISTS (SELECT 1 ${itemWithCollection} CROSS JOIN json_tree(${itemValues}) AS named WHERE ${activeCollections(projectId)} AND named.type = 'text' AND named.value = ${assetId} AND ${isActiveItemField})`;
}

/**
 * The items that have images, in their draft or published values, in
 * development and live data. A development copy of a live item is that item.
 */
const itemUses = Effect.fnUntraced(function* (
  projectId: string,
  includeAll: boolean,
) {
  const { db, query } = yield* Database;
  const checkpoint = yield* Checkpoint;
  const seesDevelopment = yield* checkpoint.allows(
    projectId,
    'editor.editData',
  );
  const seesDrafts = yield* checkpoint.allows(projectId, 'editor.editItems');
  const rows = yield* query(() =>
    db.all<{
      assetId: string;
      itemId: string;
      environment: ItemEnvironment;
      slug: string;
      title: string | null;
      publishedTitle: string | null;
      collectionId: string;
      collection: string;
      isArchived: number;
      inDraft: number;
      inPublished: number;
    }>(
      sql`SELECT ${projectAssets.id} AS assetId, ${collectionItems.id} AS itemId, ${collectionItems.environment} AS environment, ${collectionItems.slug} AS slug, ${storedTitle(collectionItems.draft)} AS title, ${storedTitle(collectionItems.published)} AS publishedTitle, ${projectCollections.id} AS collectionId, ${projectCollections.name} AS collection, ${projectParts.archivedAt} IS NOT NULL AS isArchived, max(named.fullkey LIKE '$[0]%' AND ${isActiveItemField}) AS inDraft, max(named.fullkey LIKE '$[1]%' AND ${isActiveItemField}) AS inPublished ${itemWithCollection} ${imagesIn(itemValues)} WHERE ${activeCollections(projectId)} AND ${inLibrary(projectId)} GROUP BY ${projectAssets.id}, ${collectionItems.id}, ${collectionItems.environment} ORDER BY ${projectCollections.createdAt}, ${collectionItems.position}`,
    ),
  );
  const uses = rows.map((row): FoundUse & { kind: 'item' } => {
    const isLive = row.environment === 'live';
    const readsDraft = isLive ? seesDrafts : seesDevelopment;
    const title = readsDraft ? row.title : row.publishedTitle;

    return {
      kind: 'item',
      assetId: row.assetId,
      itemId: row.itemId,
      item: title || row.slug,
      collectionId: row.collectionId,
      collection: row.collection,
      environment: row.environment,
      heldBy: heldBy(row),
      archived: row.isArchived === 1,
      hidden: !readsDraft && !(isLive && row.inPublished === 1),
    };
  });

  if (includeAll) {
    return uses;
  }

  return uses.filter(
    (use) =>
      !uses.some(
        (other) =>
          other !== use &&
          other.assetId === use.assetId &&
          other.itemId === use.itemId &&
          itemRank(other) > itemRank(use),
      ),
  );
});

function heldBy({
  inDraft,
  inPublished,
}: {
  inDraft: number;
  inPublished: number;
}) {
  if (inDraft === 1) {
    return 'values';
  }

  return inPublished === 1 ? 'published' : 'removed-field';
}

/** Which of an item's versions says the most about where an image is used. */
function itemRank({
  hidden,
  heldBy,
  environment,
}: FoundUse & { kind: 'item' }) {
  return (
    (hidden ? 0 : 4) +
    (heldBy === 'removed-field' ? 0 : 2) +
    (environment === 'live' ? 1 : 0)
  );
}

/** The variables that name images, such as one that a page is given. */
const variableUses = Effect.fnUntraced(function* (projectId: string) {
  const { db, query } = yield* Database;
  const rows = yield* query(() =>
    db.all<{ assetId: string; variableId: string; variable: string }>(
      sql`SELECT DISTINCT ${projectAssets.id} AS assetId, item.value ->> '$.id' AS variableId, item.value ->> '$.name' AS variable FROM ${projectVariables} CROSS JOIN ${variableRevisions} ON ${variableRevisions.applicationId} = ${projectVariables.applicationId} AND ${variableRevisions.revision} = ${projectVariables.revision} CROSS JOIN json_each(${variableRevisions.document}, '$.variables') AS item ${imagesIn(sql`item.value`)} WHERE ${projectVariables.applicationId} = ${projectId} AND ${inLibrary(projectId)}`,
    ),
  );

  return rows.map(
    (row): FoundUse => ({ kind: 'variable', hidden: false, ...row }),
  );
});

/** The open drafts of everyone that have images of the library. */
const draftUses = Effect.fnUntraced(function* (projectId: string) {
  const { db, query } = yield* Database;
  const actor = yield* Actor;
  const rows = yield* query(() =>
    db.all<{ assetId: string; draftId: string; ownerId: string }>(
      sql`SELECT DISTINCT ${projectAssets.id} AS assetId, ${drafts.id} AS draftId, ${drafts.ownerId} AS ownerId FROM ${drafts} CROSS JOIN ${draftChanges} ON ${draftChanges.draftId} = ${drafts.id} ${imagesIn(draftChanges.document)} WHERE ${drafts.applicationId} = ${projectId} AND ${drafts.expiresAt} > ${Date.now()} AND ${draftChanges.kind} NOT IN ('image', 'removal') AND ${inLibrary(projectId)}`,
    ),
  );
  const own = rows.flatMap(({ draftId, ownerId }) =>
    ownerId === actor.id ? [draftId] : [],
  );
  const names =
    own.length === 0
      ? []
      : yield* query(() =>
          db
            .select({ draftId: draftChanges.draftId, name: draftedAppName })
            .from(draftChanges)
            .where(
              and(
                sql`${draftChanges.draftId} IN (SELECT value FROM json_each(${JSON.stringify(own)}))`,
                inArray(draftChanges.kind, ['app', 'edits']),
              ),
            ),
        );

  return rows.map(
    ({ assetId, draftId, ownerId }): FoundUse => ({
      kind: 'draft',
      assetId,
      draftId,
      draft: names.find((item) => item.draftId === draftId)?.name ?? '',
      // Only the person that a draft is for can open it.
      hidden: ownerId !== actor.id,
    }),
  );
});

/**
 * What plugins of the project keep in their own tables. The platform does not
 * know what a plugin means by its columns, so it looks at every text.
 */
const pluginUses = Effect.fnUntraced(function* (projectId: string) {
  const database = yield* Database;
  const servers = yield* installedIn(
    database,
    yield* IncludedServers,
    projectId,
  );
  const { db, query } = database;
  const searches = servers.flatMap(({ server }) =>
    Object.values(server.tables).flatMap((table) => {
      const { applicationId, ...columns } = getTableColumns(table);

      if (!applicationId) {
        return [];
      }

      return Object.values(columns).flatMap((column): SQL[] => {
        if (column.getSQLType() !== 'text') {
          return [];
        }

        const images =
          column.dataType === 'json'
            ? imagesIn(column)
            : sql`CROSS JOIN ${projectAssets} ON ${projectAssets.id} = ${column}`;

        return [
          sql`SELECT ${projectAssets.id} AS assetId, ${server.plugin.name} AS plugin FROM ${table} ${images} WHERE ${applicationId} = ${projectId} AND ${inLibrary(projectId)}`,
        ];
      });
    }),
  );
  // One statement of them all would have more parts than the database takes.
  const rows = yield* Effect.forEach(
    searches,
    (search) =>
      query(() => db.all<{ assetId: string; plugin: string }>(search)),
    { concurrency: 4 },
  );
  const found = new Map(
    rows.flat().map((row) => [`${row.plugin} ${row.assetId}`, row]),
  );

  return [...found.values()].map(
    (row): FoundUse => ({ kind: 'plugin', hidden: false, ...row }),
  );
});

/** What plugins say that whole sites show. It fails when one can't answer. */
const siteUses = Effect.fnUntraced(function* (projectId: string) {
  const siteHeads = yield* SiteHeads;
  const users = yield* siteHeads.imageUsers(projectId);

  return users.flatMap(({ assetIds, plugin, appId, app, archived }) =>
    [...new Set(assetIds)].map(
      (assetId): FoundUse => ({
        kind: 'site',
        assetId,
        plugin,
        partId: appId,
        app,
        archived,
        hidden: false,
      }),
    ),
  );
});

/**
 * Where saved work, drafts and plugins use the images of a project, whether or
 * not whoever asks can see it there. It checks no permission to ask.
 */
export const savedAssetUses = Effect.fnUntraced(function* (
  projectId: string,
  { includeAllItemUses = false } = {},
) {
  const { components } = (yield* savedComponents(projectId)).components;
  const uses = yield* Effect.all(
    [
      pageUses(projectId, components),
      componentUses(projectId, components),
      itemUses(projectId, includeAllItemUses),
      variableUses(projectId),
      draftUses(projectId),
      pluginUses(projectId),
    ],
    { concurrency: 3 },
  );

  return uses.flat();
});

/** What whole sites show, together with the uses that were `found` before. */
export const withSiteUses = Effect.fnUntraced(function* (
  projectId: string,
  found: readonly FoundUse[],
) {
  const sites = yield* siteUses(projectId);

  return [
    // What a plugin keeps for a site says less than what it shows there.
    ...found.filter(
      (use) =>
        use.kind !== 'plugin' ||
        !sites.some(
          (site) =>
            site.kind === 'site' &&
            site.plugin === use.plugin &&
            site.assetId === use.assetId,
        ),
    ),
    ...sites,
  ];
});

/**
 * The images that the sites which are live now have copies of. Those outlive
 * the library, so they only tell that visitors still see an image.
 */
export const releaseUses = Effect.fnUntraced(function* (projectId: string) {
  const { db, query } = yield* Database;
  const storage = yield* SiteStorage;
  const live = yield* query(() =>
    db
      .select({
        releaseId: sql<string>`${partTargets.liveReleaseId}`,
        partId: projectParts.id,
        app: projectParts.name,
      })
      .from(partTargets)
      .innerJoin(projectParts, eq(projectParts.id, partTargets.partId))
      .where(
        and(
          eq(partTargets.applicationId, projectId),
          isNotNull(partTargets.liveReleaseId),
        ),
      ),
  );
  const copies = yield* Effect.forEach(
    live.flatMap((release) => [
      {
        release,
        folder: releaseKey(projectId, release.releaseId, siteImagesDirectory),
      },
      // Those that a page shows once someone visits it.
      {
        release,
        folder: releaseSourceKey(projectId, release.releaseId, 'images/'),
      },
    ]),
    ({ release: { partId, app }, folder }) =>
      Effect.map(storage.list(folder), (keys) =>
        [...keys.keys()].flatMap((key) =>
          [...idsIn(key.slice(folder.length))].map((assetId) => ({
            assetId,
            partId,
            app,
          })),
        ),
      ),
    { concurrency: 4 },
  );
  const found = new Map(
    copies.flat().map((copy) => [`${copy.partId} ${copy.assetId}`, copy]),
  );

  return [...found.values()].map(
    (copy): FoundUse => ({ kind: 'release', hidden: false, ...copy }),
  );
});

/** What keeps an image from being deleted, in words for people. */
export function namesOfUses(uses: readonly FoundUse[]) {
  return [
    ...pageNames(uses.filter((use) => use.kind === 'page')),
    ...uses.flatMap((use) => {
      switch (use.kind) {
        case 'component':
          return [`${use.component} (component)`];
        case 'variable':
          return [`${use.variable} (variable)`];
        case 'draft':
          return [use.hidden ? 'Someone else’s draft' : 'A draft of yours'];
        case 'plugin':
          return [use.plugin];
        case 'item':
          return use.heldBy === 'removed-field' ? [] : [itemName(use)];
        default:
          return [];
      }
    }),
  ];
}

function itemName({
  hidden,
  collection,
  item,
  environment,
}: FoundUse & { kind: 'item' }) {
  if (hidden) {
    return `${collection} · an item you can’t see`;
  }

  return `${collection} · ${item}${environment === 'development' ? ' (development data)' : ''}`;
}
