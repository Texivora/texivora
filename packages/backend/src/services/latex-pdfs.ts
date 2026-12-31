import { auditEvents } from '@texivora/database/schema';
import { AccessDeniedError, PluginRefusedError } from '@texivora/kernel';
import { sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { Actor } from './actor';
import { Database } from './database';
import { Execution } from './execution';
import { underHourlyLimit } from './hourly-limit';
import { isInProject } from './ownership';

/** The Worker with the LaTeX container, as Studio is bound to it. */
export type LatexBinding = {
  makePdf(document: {
    workspaceId: string;
    source: string;
    engine: 'pdflatex' | 'xelatex' | 'lualatex';
  }): Promise<{ pdf: ArrayBuffer } | { problem: string }>;
};

/** How many PDFs are made in an hour, in all workspaces of an owner. */
const pdfsPerHour = 60;
const operation = 'latex.madePdf';

function refuse(reason: string) {
  return Effect.fail(new PluginRefusedError({ reason }));
}

const unavailable = 'PDFs can’t be made right now. Try again later.';

/** Makes PDFs of LaTeX for plugins, which only the core can reach. */
export class LatexPdfs extends Context.Service<
  LatexPdfs,
  {
    make: (
      scope: { projectId: string; workspaceId: string },
      document: Omit<Parameters<LatexBinding['makePdf']>[0], 'workspaceId'>,
    ) => Effect.Effect<Uint8Array<ArrayBuffer>, unknown, Actor>;
  }
>()('@texivora/backend/LatexPdfs') {
  static layer(binding: LatexBinding | undefined) {
    return Layer.effect(
      LatexPdfs,
      Effect.gen(function* () {
        const { db, commit } = yield* Database;
        const execution = yield* Execution;

        return {
          make: Effect.fnUntraced(function* (
            { projectId, workspaceId },
            document,
          ) {
            const actor = yield* Actor;

            if (!binding) {
              return yield* refuse(unavailable);
            }

            // It counts before it runs, so that many at once count as well.
            yield* commit(
              sql`${isInProject(actor.id, projectId)} AND ${underHourlyLimit(workspaceId, operation, pdfsPerHour)}`,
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
                () =>
                  refuse(
                    'Too many PDFs were made in the last hour. Try again later.',
                  ),
              ),
            );
            const result = yield* Effect.tryPromise(() =>
              binding.makePdf({ workspaceId, ...document }),
            ).pipe(
              Effect.tapError(() =>
                Effect.sync(() =>
                  execution.logger.diagnostic('latex.failed', 'warn'),
                ),
              ),
              Effect.catch(() => refuse(unavailable)),
            );

            return 'problem' in result
              ? yield* refuse(result.problem)
              : new Uint8Array(result.pdf);
          }),
        };
      }),
    );
  }
}
