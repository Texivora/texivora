import type { Database as DatabaseClient } from '@texivora/database';
import type { SQL } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';
import { Effect, Layer } from 'effect';
import { Actor } from '../src/services/actor';
import { Applications } from '../src/services/applications';
import { Database } from '../src/services/database';
import { Execution } from '../src/services/execution';
import { Notes } from '../src/services/notes';
import { Pages } from '../src/services/pages';
import { Projects } from '../src/services/projects';
import { Sharing } from '../src/services/sharing';
import { SiteStorage } from '../src/services/site-storage';
import { Sites } from '../src/services/sites';
import { Themes } from '../src/services/themes';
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

function servicesFor(
  db: DatabaseClient,
  executionId: string,
  sites?: R2Bucket,
) {
  const platform = Layer.mergeAll(
    Database.layer(db.$client),
    SiteStorage.layer(sites),
    Layer.succeed(Execution, {
      id: executionId,
      headers: new Headers(),
      logger: { diagnostic: () => undefined },
    }),
  );

  return Layer.mergeAll(
    Workspaces.layer,
    Sharing.layer,
    Notes.layer,
    Projects.layer,
    Pages.layer,
    Sites.layer,
  ).pipe(
    Layer.provideMerge(Themes.layer),
    Layer.provideMerge(Applications.layer),
    Layer.provideMerge(platform),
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
            Effect.provide(servicesFor(db, executionId, sites)),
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

export function createNotes(
  db: DatabaseClient,
  actorId: string,
  executionId: string = crypto.randomUUID(),
) {
  return promised(Notes.use(Effect.succeed), db, { id: actorId }, executionId);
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
) {
  return promised(Pages.use(Effect.succeed), db, { id: actorId }, executionId);
}

export function createSites(
  db: DatabaseClient,
  actorId: string,
  sites: R2Bucket | undefined,
  executionId = crypto.randomUUID(),
) {
  return promised(
    Sites.use(Effect.succeed),
    db,
    { id: actorId },
    executionId,
    sites,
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

export function createThemes(
  db: DatabaseClient,
  actorId: string,
  executionId = crypto.randomUUID(),
) {
  return promised(Themes.use(Effect.succeed), db, { id: actorId }, executionId);
}
