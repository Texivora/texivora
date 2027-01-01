import type { Database as DatabaseClient } from '@texivora/database';
import { role, type roleDraft } from '@texivora/permissions-plugin';
import { server as permissionsServer } from '@texivora/permissions-plugin/server';
import type { SQL } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';
import { Effect, Layer } from 'effect';
import type { z } from 'zod';
import { Config } from '../src/config/config';
import { Activity } from '../src/services/activity';
import { ActivityEntries } from '../src/services/activity-entries';
import { ActivityRecovery } from '../src/services/activity-recovery';
import { Actor } from '../src/services/actor';
import { AppDrafts } from '../src/services/app-drafts';
import { AppEdits } from '../src/services/app-edits';
import { Applications } from '../src/services/applications';
import { Assets } from '../src/services/assets';
import { Checkpoint } from '../src/services/checkpoint';
import { Collections } from '../src/services/collections';
import { Components } from '../src/services/components';
import { Database } from '../src/services/database';
import { DomainUpkeep } from '../src/services/domain-upkeep';
import { Domains } from '../src/services/domains';
import { DraftActions } from '../src/services/draft-actions';
import { DraftCollections } from '../src/services/draft-collections';
import { DraftData } from '../src/services/draft-data';
import { DraftImages } from '../src/services/draft-images';
import { DraftItems } from '../src/services/draft-items';
import { DraftName } from '../src/services/draft-name';
import { DraftRedirects } from '../src/services/draft-redirects';
import { DraftRemovals } from '../src/services/draft-removals';
import { DraftStore } from '../src/services/draft-store';
import { DrawnSites } from '../src/services/drawn-sites';
import { ElementLimits } from '../src/services/element-limits';
import { Execution } from '../src/services/execution';
import { Fonts } from '../src/services/fonts';
import { Hostnames } from '../src/services/hostnames';
import { IconPacks } from '../src/services/icon-packs';
import { Icons } from '../src/services/icons';
import {
  type IncludedServer,
  IncludedServers,
} from '../src/services/included-servers';
import { type LatexBinding, LatexPdfs } from '../src/services/latex-pdfs';
import { Members } from '../src/services/members';
import { PageContents } from '../src/services/page-contents';
import { Pages } from '../src/services/pages';
import { PluginActions } from '../src/services/plugin-actions';
import { PluginServers } from '../src/services/plugin-servers';
import { Plugins } from '../src/services/plugins';
import { Projects } from '../src/services/projects';
import { PublishedQueries } from '../src/services/published-queries';
import { Queries } from '../src/services/queries';
import { Redirects } from '../src/services/redirects';
import { Sharing } from '../src/services/sharing';
import { SiteData } from '../src/services/site-data';
import { SiteHeads } from '../src/services/site-heads';
import { SitePages } from '../src/services/site-pages';
import { SiteStorage } from '../src/services/site-storage';
import { Sites } from '../src/services/sites';
import { SourceAnswers } from '../src/services/source-answers';
import { Storage } from '../src/services/storage';
import { Themes } from '../src/services/themes';
import { Variables } from '../src/services/variables';
import { WorkspacePlugins } from '../src/services/workspace-plugins';
import { Workspaces } from '../src/services/workspaces';

export {
  findOpenInvitation,
  hashInvitationToken,
} from '../src/services/sharing';

type Promised<T> = {
  [K in keyof T]: T[K] extends (
    ...args: infer Args
  ) => Effect.Effect<infer A, infer _E, infer _R>
    ? (...args: Args) => Promise<A>
    : never;
};

// Only the asset tests store private images; other tests never reach the
// bucket, so a missing one is never used.
function servicesFor(
  db: DatabaseClient,
  executionId: string,
  sites?: R2Bucket,
  images?: R2Bucket,
  agent?: Execution['Service']['agent'],
  servers?: readonly IncludedServer[],
  latex?: LatexBinding,
) {
  const platform = Layer.mergeAll(
    Config.layer({
      BETTER_AUTH_SECRET: 'test-secret-for-collection-generation',
      BETTER_AUTH_URL: 'http://localhost:3000',
      OPENROUTER_API_KEY: 'test-sample-key',
      CUSTOM_HOSTNAMES_ZONE_ID: '0'.repeat(32),
      CUSTOM_HOSTNAMES_API_TOKEN: 'test-hostnames-token',
      CUSTOM_HOSTNAMES_TARGET: 'domains.example.test',
    }),
    Database.layer(db.$client),
    Storage.layer(images as R2Bucket),
    SiteStorage.layer(sites),
    Layer.succeed(Execution, {
      id: executionId,
      headers: new Headers(),
      agent,
      logger: {
        diagnostic: () => undefined,
        domainsUnavailable: () => undefined,
      },
    }),
  );

  return Layer.mergeAll(
    Workspaces.layer,
    Members.layer,
    Sharing.layer,
    PluginServers.layer,
    Projects.layer,
    AppEdits.layer,
    PageContents.layer,
    Sites.layer,
    Domains.layer,
    Redirects.layer,
    DomainUpkeep.layer,
    ActivityRecovery.layer.pipe(
      Layer.provideMerge(ActivityEntries.layer),
      Layer.provideMerge(Activity.layer),
    ),
    Assets.layer,
    Plugins.layer,
    IconPacks.layer,
  ).pipe(
    Layer.provideMerge(Layer.mergeAll(AppDrafts.layer, DraftRemovals.layer)),
    Layer.provideMerge(
      Layer.mergeAll(DraftActions.layer, WorkspacePlugins.layer),
    ),
    Layer.provideMerge(Hostnames.layer),
    Layer.provideMerge(Pages.layer),
    Layer.provideMerge(DrawnSites.layer),
    // Publishing and item changes render sites with their live data.
    Layer.provideMerge(
      Layer.mergeAll(
        Fonts.layer,
        Icons.layer,
        PluginActions.layer,
        SiteHeads.layer,
      ),
    ),
    Layer.provideMerge(SiteData.layer),
    Layer.provideMerge(Layer.mergeAll(SitePages.layer, SourceAnswers.layer)),
    Layer.provideMerge(PublishedQueries.layer),
    Layer.provideMerge(Queries.layer),
    Layer.provideMerge(Components.layer),
    Layer.provideMerge(
      DraftData.layer.pipe(Layer.provideMerge(DraftCollections.layer)),
    ),
    Layer.provideMerge(
      Layer.mergeAll(
        DraftItems.layer,
        DraftImages.layer,
        DraftRedirects.layer,
        DraftName.layer,
      ),
    ),
    Layer.provideMerge(DraftStore.layer),
    Layer.provideMerge(Layer.mergeAll(Variables.layer, ElementLimits.layer)),
    Layer.provideMerge(Collections.layer),
    Layer.provideMerge(Themes.layer),
    Layer.provideMerge(Applications.layer),
    Layer.provideMerge(
      Layer.mergeAll(Checkpoint.layer, LatexPdfs.layer(latex)).pipe(
        Layer.provideMerge(
          servers
            ? Layer.succeed(IncludedServers, servers)
            : IncludedServers.layer,
        ),
        Layer.provideMerge(platform),
      ),
    ),
  );
}

// Lets the tests call services as one user and await plain promises.
function promised<T extends object>(
  service: Effect.Effect<
    T,
    never,
    Layer.Success<ReturnType<typeof servicesFor>>
  >,
  db: DatabaseClient,
  actor: { id: string; email?: string },
  executionId: string,
  sites?: R2Bucket,
  images?: R2Bucket,
  agent?: Execution['Service']['agent'],
  servers?: readonly IncludedServer[],
  latex?: LatexBinding,
) {
  return new Proxy({} as Promised<T>, {
    get:
      (_target, key) =>
      (...args: unknown[]) =>
        Effect.runPromise(
          service.pipe(
            Effect.flatMap((value) => {
              const method = value[key as keyof T] as (
                ...values: unknown[]
              ) => Effect.Effect<unknown, unknown, Actor>;

              return method(...args);
            }),
            Effect.provideService(Actor, { email: '', name: '', ...actor }),
            Effect.provide(
              servicesFor(
                db,
                executionId,
                sites,
                images,
                agent,
                servers,
                latex,
              ),
            ),
          ),
        ),
  });
}

export function createManagement(
  db: DatabaseClient,
  actorId: string,
  executionId: string = crypto.randomUUID(),
) {
  return promised(
    Effect.gen(function* () {
      return { ...(yield* Workspaces), ...(yield* Applications) };
    }),
    db,
    { id: actorId },
    executionId,
  );
}

export function createSharing(
  db: DatabaseClient,
  actor: { id: string; email: string },
  executionId: string = crypto.randomUUID(),
) {
  return promised(Sharing.use(Effect.succeed), db, actor, executionId);
}

export function createMembers(db: DatabaseClient, actorId: string) {
  return promised(
    Members.use(Effect.succeed),
    db,
    { id: actorId },
    crypto.randomUUID(),
  );
}

export function createPluginServers(
  db: DatabaseClient,
  actorId: string,
  executionId: string = crypto.randomUUID(),
  servers?: readonly IncludedServer[],
  images?: R2Bucket,
  latex?: LatexBinding,
) {
  return promised(
    PluginServers.use(Effect.succeed),
    db,
    { id: actorId },
    executionId,
    undefined,
    images,
    undefined,
    servers,
    latex,
  );
}

export function createFonts(
  db: DatabaseClient,
  actorId: string,
  images: R2Bucket,
) {
  return promised(
    Fonts.use(Effect.succeed),
    db,
    { id: actorId },
    crypto.randomUUID(),
    undefined,
    images,
  );
}

/** Makes a role for a workspace, as its owner does, and gives its ID. */
export async function createRole(
  db: DatabaseClient,
  ownerId: string,
  workspaceId: string,
  draft: z.input<typeof roleDraft>,
) {
  const plugins = createPluginServers(db, ownerId);
  await plugins.runForWorkspace(workspaceId, permissionsServer.id, {
    kind: 'action',
    name: 'saveRole',
    input: draft,
  });
  const roles = role.array().parse(
    await plugins.runForWorkspace(workspaceId, permissionsServer.id, {
      kind: 'query',
      name: 'roles',
    }),
  );

  return roles.find(({ name }) => name === draft.name)!.id;
}

export function createProjects(db: DatabaseClient, actorId: string) {
  return promised(
    Projects.use(Effect.succeed),
    db,
    { id: actorId },
    crypto.randomUUID(),
  );
}

export function createPages(
  db: DatabaseClient,
  actorId: string,
  executionId = crypto.randomUUID(),
  servers?: readonly IncludedServer[],
) {
  return promised(
    Pages.use(Effect.succeed),
    db,
    { id: actorId },
    executionId,
    undefined,
    undefined,
    undefined,
    servers,
  );
}

/** A service, for a person or for an agent that works for them. */
function forAgent<Service extends object>(
  tag: Parameters<typeof promised<Service>>[0],
  db: DatabaseClient,
  actorId: string,
  agentId?: string,
) {
  const actor = { id: actorId, email: '', name: '' };

  return promised(
    tag,
    db,
    actor,
    crypto.randomUUID(),
    undefined,
    undefined,
    agentId ? { id: agentId, user: actor, permissions: [] } : undefined,
  );
}

export function createPageContents(db: DatabaseClient, actorId: string) {
  return forAgent(PageContents.use(Effect.succeed), db, actorId);
}

export function createAppDrafts(
  db: DatabaseClient,
  actorId: string,
  agentId?: string,
) {
  return forAgent(AppDrafts.use(Effect.succeed), db, actorId, agentId);
}

export function createAppEdits(
  db: DatabaseClient,
  actorId: string,
  agentId?: string,
) {
  return forAgent(AppEdits.use(Effect.succeed), db, actorId, agentId);
}

export function createDraftRemovals(
  db: DatabaseClient,
  actorId: string,
  agentId?: string,
) {
  return forAgent(DraftRemovals.use(Effect.succeed), db, actorId, agentId);
}

export function createDraftData(
  db: DatabaseClient,
  actorId: string,
  agentId?: string,
) {
  return forAgent(DraftData.use(Effect.succeed), db, actorId, agentId);
}

export function createDraftCollections(
  db: DatabaseClient,
  actorId: string,
  agentId?: string,
) {
  return forAgent(DraftCollections.use(Effect.succeed), db, actorId, agentId);
}

export function createDraftItems(
  db: DatabaseClient,
  actorId: string,
  agentId?: string,
) {
  return forAgent(DraftItems.use(Effect.succeed), db, actorId, agentId);
}

export function createDraftStore(
  db: DatabaseClient,
  actorId: string,
  agentId?: string,
) {
  return forAgent(DraftStore.use(Effect.succeed), db, actorId, agentId);
}

export function createPublishedQueries(db: DatabaseClient) {
  return forAgent(PublishedQueries.use(Effect.succeed), db, '');
}

export function createSites(
  db: DatabaseClient,
  actorId: string,
  sites: R2Bucket | undefined,
  executionId = crypto.randomUUID(),
  images?: R2Bucket,
) {
  return promised(
    Sites.use(Effect.succeed),
    db,
    { id: actorId },
    executionId,
    sites,
    images,
  );
}

export function createSiteData(
  db: DatabaseClient,
  actorId: string,
  sites: R2Bucket,
  images: R2Bucket,
) {
  return promised(
    SiteData.use(Effect.succeed),
    db,
    { id: actorId },
    crypto.randomUUID(),
    sites,
    images,
  );
}

export function createSourceAnswers(
  db: DatabaseClient,
  actorId: string,
  images: R2Bucket,
) {
  return promised(
    SourceAnswers.use(Effect.succeed),
    db,
    { id: actorId },
    crypto.randomUUID(),
    undefined,
    images,
  );
}

export function commitMutation<
  T extends readonly [BatchItem<'sqlite'>, ...BatchItem<'sqlite'>[]],
>(db: DatabaseClient, authorized: SQL, statements: T) {
  return Effect.runPromise(
    Database.use((database) => database.commit(authorized, statements)).pipe(
      Effect.provide(Database.layer(db.$client)),
    ),
  );
}

export function createActivity(db: DatabaseClient, actorId: string) {
  return promised(
    Activity.use(Effect.succeed),
    db,
    { id: actorId },
    crypto.randomUUID(),
  );
}

export function createActivityEntries(db: DatabaseClient, actorId: string) {
  return promised(
    ActivityEntries.use(Effect.succeed),
    db,
    { id: actorId },
    crypto.randomUUID(),
  );
}

export function createActivityRecovery(db: DatabaseClient, actorId: string) {
  return promised(
    ActivityRecovery.use(Effect.succeed),
    db,
    { id: actorId },
    crypto.randomUUID(),
  );
}

export function createThemes(
  db: DatabaseClient,
  actorId: string,
  executionId = crypto.randomUUID(),
) {
  return promised(Themes.use(Effect.succeed), db, { id: actorId }, executionId);
}

export function createAssets(
  db: DatabaseClient,
  actorId: string,
  images: R2Bucket,
  executionId = crypto.randomUUID(),
  sites?: R2Bucket,
) {
  return promised(
    Assets.use(Effect.succeed),
    db,
    { id: actorId },
    executionId,
    sites,
    images,
  );
}

export function createVariables(
  db: DatabaseClient,
  actorId: string,
  executionId = crypto.randomUUID(),
) {
  return promised(
    Variables.use(Effect.succeed),
    db,
    { id: actorId },
    executionId,
  );
}

export function createComponents(
  db: DatabaseClient,
  actorId: string,
  executionId = crypto.randomUUID(),
) {
  return promised(
    Components.use(Effect.succeed),
    db,
    { id: actorId },
    executionId,
  );
}

export function createQueries(
  db: DatabaseClient,
  actorId: string,
  executionId = crypto.randomUUID(),
  servers?: readonly IncludedServer[],
) {
  return promised(
    Queries.use(Effect.succeed),
    db,
    { id: actorId },
    executionId,
    undefined,
    undefined,
    undefined,
    servers,
  );
}

export function createCollections(
  db: DatabaseClient,
  actorId: string,
  executionId = crypto.randomUUID(),
  servers?: readonly IncludedServer[],
) {
  return promised(
    Collections.use(Effect.succeed),
    db,
    { id: actorId },
    executionId,
    undefined,
    undefined,
    undefined,
    servers,
  );
}

export function createDomains(db: DatabaseClient, actorId: string) {
  return promised(
    Domains.use(Effect.succeed),
    db,
    { id: actorId },
    crypto.randomUUID(),
  );
}

export function createRedirects(db: DatabaseClient, actorId: string) {
  return promised(
    Redirects.use(Effect.succeed),
    db,
    { id: actorId },
    crypto.randomUUID(),
  );
}

export function createDomainUpkeep(db: DatabaseClient) {
  return promised(
    DomainUpkeep.use(Effect.succeed),
    db,
    // Nobody asks for it, so it has no user of its own.
    { id: 'none' },
    crypto.randomUUID(),
  );
}

export function createIcons(
  db: DatabaseClient,
  actorId: string,
  images: R2Bucket,
) {
  return promised(
    Icons.use(Effect.succeed),
    db,
    { id: actorId },
    crypto.randomUUID(),
    undefined,
    images,
  );
}

export function createIconPacks(
  db: DatabaseClient,
  actorId: string,
  images: R2Bucket,
) {
  return promised(
    IconPacks.use(Effect.succeed),
    db,
    { id: actorId },
    crypto.randomUUID(),
    undefined,
    images,
  );
}

export function createWorkspacePlugins(
  db: DatabaseClient,
  actorId: string,
  images: R2Bucket,
) {
  return promised(
    WorkspacePlugins.use(Effect.succeed),
    db,
    { id: actorId },
    crypto.randomUUID(),
    undefined,
    images,
  );
}

export function createPlugins(
  db: DatabaseClient,
  actorId: string,
  images?: R2Bucket,
  servers?: readonly IncludedServer[],
) {
  return promised(
    Plugins.use(Effect.succeed),
    db,
    { id: actorId },
    crypto.randomUUID(),
    undefined,
    images,
    undefined,
    servers,
  );
}
