import { draftChanges, projectParts } from '@texivora/database/schema';
import { AccessDeniedError, partName } from '@texivora/kernel';
import { and, eq, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { z } from 'zod';
import { Database } from './database';
import {
  changeOf,
  changeUnchanged,
  DraftStore,
  draftUnchanged,
  refuse,
  roomInDraft,
} from './draft-store';
import { parseInput } from './input';

const nameChange = z.strictObject({ name: partName });

/** What a draft calls its app. */
const makeDraftName = Effect.gen(function* () {
  const { db, query } = yield* Database;
  const store = yield* DraftStore;

  /** Only who can rename the app in Studio can have an agent do it. */
  const requireOwner = Effect.fnUntraced(function* (projectId: string) {
    return yield* store.scope(projectId, 'workspace.manageProject').pipe(
      Effect.catchIf(
        (error) => error instanceof AccessDeniedError,
        () => refuse('Only the owner of the workspace can rename an app.'),
      ),
    );
  });

  /**
   * Renames a new app at once, as it is only in the draft. One the project has
   * gets the name once the person accepts that. Its present name takes the
   * change back.
   */
  const rename = Effect.fnUntraced(function* (
    projectId: string,
    draftId: string,
    name: string,
  ) {
    yield* store.requireAgent;
    yield* requireOwner(projectId);

    return yield* store.retried(
      Effect.gen(function* () {
        const draft = yield* store.readDraft(projectId, draftId);
        const { app, edits, renamed } = draft;

        if (!edits) {
          yield* store.writeDraft(projectId, draftId, draftUnchanged(draft), [
            db
              .update(draftChanges)
              .set({
                document: sql`json_set(${draftChanges.document}, '$.name', ${name})`,
              })
              .where(
                and(
                  eq(draftChanges.draftId, draftId),
                  eq(draftChanges.kind, 'app'),
                ),
              ),
          ]);

          return { name };
        }

        const [part] = yield* query(() =>
          db
            .select({ name: projectParts.name })
            .from(projectParts)
            .where(
              and(
                eq(projectParts.id, app.id),
                eq(projectParts.applicationId, projectId),
              ),
            ),
        );
        const isSame = part?.name === name;

        if (renamed && isSame) {
          yield* store.writeDraft(
            projectId,
            draftId,
            changeUnchanged(draftId, 'name', renamed),
            [
              db
                .delete(draftChanges)
                .where(changeOf(draftId, 'name', renamed.id)),
            ],
          );
        } else if (renamed) {
          yield* store.updateChange(projectId, draftId, 'name', renamed, {
            name,
            base: renamed.base,
          });
        } else if (!isSame) {
          yield* store.insertChange(
            projectId,
            draftId,
            {
              kind: 'name',
              id: crypto.randomUUID(),
              document: { name, base: part?.name },
            },
            roomInDraft(draftId, 'name', 1),
          );
        }

        return { name };
      }),
    );
  });

  /** Gives the app its new name, while it still has the one it was seen with. */
  const acceptance = Effect.fnUntraced(function* (
    projectId: string,
    partId: string,
    { before, name: input }: { before: string; name: string },
    now: Date,
  ) {
    const { authorized } = yield* requireOwner(projectId);
    const { name } = yield* parseInput(nameChange, { name: input });

    return {
      guard: sql`${authorized} AND EXISTS (SELECT 1 FROM ${projectParts} WHERE id = ${partId} AND name = ${before})`,
      statements: [
        db
          .update(projectParts)
          .set({
            name,
            revision: sql`${projectParts.revision} + 1`,
            updatedAt: now,
          })
          .where(eq(projectParts.id, partId)),
      ],
    };
  });

  return { rename, acceptance };
});

export class DraftName extends Context.Service<DraftName>()(
  '@texivora/backend/DraftName',
  { make: makeDraftName },
) {
  static layer = Layer.effect(DraftName, DraftName.make);
}
