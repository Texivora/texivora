import { core } from '@texivora/core-plugin';
import {
  applications,
  projectAssets,
  sourceAnswers,
  workspaces,
} from '@texivora/database/schema';
import {
  findSource,
  giveFrom,
  type SourceQuestion,
  sourcesOf,
} from '@texivora/editor-plugin/sources';
import { AccessDeniedError } from '@texivora/kernel';
import { type CapabilityRequest, isSamePlugin } from '@texivora/plugin-sdk';
import { and, eq, isNotNull, isNull, lt, sql } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { z } from 'zod';
import { assetName, describeImage } from '../media/image-validation';
import { parseWebAddress } from '../website/address';
import { createDownloader, downloadImage } from '../website/download';
import { WebsiteFetch } from '../website/read';
import { Applications } from './applications';
import { Database } from './database';
import { Execution } from './execution';
import { IncludedServers } from './included-servers';
import { includedSources } from './page-elements';
import { askPlugin, installedIn } from './plugin-questions';
import { assetKey, Storage } from './storage';

const minute = 60 * 1000;
const hour = 60 * minute;
const day = 24 * hour;
/** How many things a project has asked in an hour, of all its plugins. */
const askedPerHour = 200;
/** An answer can lead to another question, as when a rule shows a preview. */
const maximumRounds = 5;
/** How many images a project holds for answers, beside its library. */
const maximumImages = 1000;
/** What nothing asks anymore goes, and is asked again if something does. */
const keptFor = 90 * day;
/** A request that stops mid-fetch can be replaced after this long. */
const askLease = minute;

/** What names a question among all of a project. */
function keyOf({ source, question }: SourceQuestion) {
  return JSON.stringify([source.author, source.plugin, source.key, question]);
}

function sourceText({ source }: SourceQuestion) {
  return JSON.stringify([source.author, source.plugin, source.key]);
}

/** How old an answer may be, and how soon to ask again without one. */
export type AnswerAge = { known: number; unknown: number };

export const answerAges = {
  /** For a site that only follows its data, as nobody waits for it. */
  any: { known: Number.POSITIVE_INFINITY, unknown: hour },
  /** For someone who publishes, and wants what is there now. */
  recent: { known: hour, unknown: 0 },
  /** For someone who builds a page. */
  building: { known: day, unknown: minute },
} satisfies Record<string, AnswerAge>;

type Project = { id: string; workspaceId: string; ownerId: string };

/**
 * Asks plugins what their values need to know, and keeps what they answer. It
 * is the core that asks, for the project, so nobody's permission counts here.
 */
const makeSourceAnswers = Effect.gen(function* () {
  const applicationsService = yield* Applications;
  const database = yield* Database;
  const execution = yield* Execution;
  const servers = yield* IncludedServers;
  const storage = yield* Storage;
  const { db, query, commit } = database;

  const readProject = Effect.fnUntraced(function* (projectId: string) {
    const [project] = yield* query(() =>
      db
        .select({
          id: applications.id,
          workspaceId: applications.workspaceId,
          ownerId: workspaces.ownerId,
        })
        .from(applications)
        .innerJoin(workspaces, eq(workspaces.id, applications.workspaceId))
        .where(eq(applications.id, projectId)),
    );

    return project ?? (yield* Effect.fail(new AccessDeniedError(undefined)));
  });

  const ofQuestion = (projectId: string, asked: SourceQuestion) =>
    and(
      eq(sourceAnswers.applicationId, projectId),
      eq(sourceAnswers.source, sourceText(asked)),
      eq(sourceAnswers.question, asked.question),
    );

  const readKept = Effect.fnUntraced(function* (
    projectId: string,
    asked: SourceQuestion,
  ) {
    const [kept] = yield* query(() =>
      db
        .update(sourceAnswers)
        .set({ usedAt: new Date() })
        .where(ofQuestion(projectId, asked))
        .returning({
          answer: sourceAnswers.answer,
          askedAt: sourceAnswers.askedAt,
        }),
    );

    return kept;
  });

  /** An image as the project has it, once for the same bytes. */
  const keepImage = Effect.fnUntraced(function* (
    { id: projectId, ownerId }: Project,
    from: URL,
  ) {
    const send = yield* WebsiteFetch;
    const bytes = yield* Effect.tryPromise(() =>
      downloadImage(send, from.href),
    );
    const image = bytes && describeImage(bytes);

    if (!image) {
      return yield* Effect.fail(new Error('This is no image that pages take.'));
    }

    const hash = yield* Effect.promise(() =>
      crypto.subtle.digest('SHA-256', bytes),
    );
    const digest = [...new Uint8Array(hash)]
      .map((byte) => byte.toString(16).padStart(2, '0'))
      .join('');
    const [same] = yield* query(() =>
      db
        .select({ id: projectAssets.id })
        .from(projectAssets)
        .where(
          and(
            eq(projectAssets.applicationId, projectId),
            eq(projectAssets.digest, digest),
            isNull(projectAssets.deletedAt),
          ),
        ),
    );

    if (same) {
      return same.id;
    }

    const id = crypto.randomUUID();
    const key = assetKey(projectId, id);
    yield* storage.put(key, bytes, image.contentType);
    yield* commit(
      sql`(SELECT count(*) FROM project_assets WHERE application_id = ${projectId} AND digest IS NOT NULL AND deleted_at IS NULL) < ${maximumImages}`,
      [
        db.insert(projectAssets).values({
          id,
          applicationId: projectId,
          key,
          name: assetName(from.pathname.split('/').at(-1) ?? null),
          ...image,
          size: bytes.byteLength,
          actorId: ownerId,
          digest,
          createdAt: new Date(),
        }),
      ],
    ).pipe(Effect.onError(() => Effect.ignore(storage.remove(key))));

    return id;
  });

  /** What only such a query can ask the core. It brings nothing private. */
  const answerCore = Effect.fnUntraced(function* (
    project: Project,
    { kind, name, input }: CapabilityRequest,
  ) {
    const { webPage, webImage } = core.queries;
    const send = yield* WebsiteFetch;

    if (kind === 'query' && name === 'webPage') {
      const from = parseWebAddress(webPage.input.parse(input).address);
      const { address, text } = yield* Effect.tryPromise(async () => {
        if (!from) {
          throw new Error('This is no address of the public internet.');
        }

        return createDownloader(send).page(from.href);
      });

      return { address: address.href, html: text };
    }

    if (kind === 'query' && name === 'webImage') {
      const from = parseWebAddress(webImage.input.parse(input).address);

      return from
        ? { image: yield* keepImage(project, from) }
        : yield* Effect.fail(new Error('This is no public address.'));
    }

    return yield* Effect.fail(new Error(`The core has no ${name} for this.`));
  });

  /** The plugin that finds this out, if the project has it. */
  const findAsked = Effect.fnUntraced(function* (
    projectId: string,
    asked: SourceQuestion,
  ) {
    const own = servers.flatMap((server) => {
      const asks = findSource(sourcesOf([server.plugin]), asked)?.asks;

      return asks ? [{ server, asks }] : [];
    });
    const [found] = yield* installedIn(
      database,
      own.map(({ server }) => server),
      projectId,
    );
    const asks = own.find(({ server }) => server === found?.server)?.asks;

    return found && asks ? { ...found, asks } : undefined;
  });

  const askOne = Effect.fnUntraced(function* (
    project: Project,
    {
      server,
      installationId,
      asks,
    }: NonNullable<Effect.Success<ReturnType<typeof findAsked>>>,
    { question }: SourceQuestion,
  ) {
    const context = yield* Effect.context<never>();

    return yield* Effect.tryPromise(async () =>
      z.json().parse(
        await askPlugin(database, server, {
          answeredBy: asks,
          input: { question },
          scope: {
            workspaceId: project.workspaceId,
            applicationId: project.id,
            installationId,
          },
          actorId: project.ownerId,
          executionId: execution.id,
          usePlugin: async (used, request) => {
            if (!isSamePlugin(used, core)) {
              throw new Error('It can only ask the core.');
            }

            return Effect.runPromiseWith(context)(answerCore(project, request));
          },
        }),
      ),
    );
  });

  /** Images that no answer has anymore, a while after they were downloaded. */
  const removeUnused = Effect.fnUntraced(function* (projectId: string) {
    const unused = and(
      eq(projectAssets.applicationId, projectId),
      isNotNull(projectAssets.digest),
      isNull(projectAssets.deletedAt),
      lt(projectAssets.createdAt, new Date(Date.now() - hour)),
      sql`NOT EXISTS (SELECT 1 FROM source_answers WHERE application_id = ${projectId} AND instr(answer, ${projectAssets.id}) > 0)`,
    );
    const removed = yield* query(() =>
      db
        .update(projectAssets)
        .set({ deletedAt: new Date() })
        .where(unused)
        .returning({ key: projectAssets.key }),
    );
    yield* Effect.forEach(
      removed,
      ({ key }) => Effect.ignore(storage.remove(key)),
      { concurrency: 4 },
    );
  });

  /**
   * What a plugin says now. It counts before it is asked, so that many at once
   * count as well. Without an answer, the last one stays.
   */
  const askAgain = Effect.fnUntraced(function* (
    project: Project,
    asked: SourceQuestion,
    kept: Effect.Success<ReturnType<typeof readKept>> | undefined,
  ) {
    const before = kept?.answer ?? null;
    const found = yield* findAsked(project.id, asked);

    if (!found) {
      return before;
    }

    const now = Date.now();
    const claim = crypto.randomUUID();
    const question = ofQuestion(project.id, asked);
    const observed = kept?.askedAt.getTime() ?? -1;
    const allowed = yield* commit(
      sql`(SELECT count(*) FROM source_answers WHERE application_id = ${project.id} AND asked_at > ${now - hour}) < ${askedPerHour}
        AND NOT EXISTS (SELECT 1 FROM source_answers WHERE ${question} AND (asked_at != ${observed} OR (claim IS NOT NULL AND asked_at > ${now - askLease})))`,
      [
        db
          .insert(sourceAnswers)
          .values({
            applicationId: project.id,
            source: sourceText(asked),
            question: asked.question,
            answer: before,
            askedAt: new Date(now),
            usedAt: new Date(now),
            claim,
          })
          .onConflictDoUpdate({
            target: [
              sourceAnswers.applicationId,
              sourceAnswers.source,
              sourceAnswers.question,
            ],
            set: { askedAt: new Date(now), usedAt: new Date(now), claim },
          }),
      ],
    ).pipe(
      Effect.as(true),
      Effect.catchIf(
        (error) => error instanceof AccessDeniedError,
        () => Effect.succeed(false),
      ),
    );

    if (!allowed) {
      return (yield* readKept(project.id, asked))?.answer ?? before;
    }

    const answer = yield* askOne(project, found, asked).pipe(
      Effect.catchCause(() =>
        Effect.sync(() => {
          execution.logger.diagnostic('source_answer.failed', 'warn');

          return undefined;
        }),
      ),
    );

    const text =
      answer === undefined || answer === null ? before : JSON.stringify(answer);
    const [updated] = yield* query(() =>
      db
        .update(sourceAnswers)
        .set({ answer: text, claim: null })
        .where(and(question, eq(sourceAnswers.claim, claim)))
        .returning({ answer: sourceAnswers.answer }),
    );

    return updated
      ? updated.answer
      : ((yield* readKept(project.id, asked))?.answer ?? null);
  });

  /**
   * An answer that is not older than this, if the plugin can be asked. Null
   * says that nobody knows.
   */
  const answer = Effect.fnUntraced(function* (
    project: Project,
    asked: SourceQuestion,
    { known, unknown }: AnswerAge,
  ) {
    const kept = yield* readKept(project.id, asked);
    const age = kept?.answer === null ? unknown : known;
    const text =
      kept && Date.now() - kept.askedAt.getTime() < age
        ? kept.answer
        : yield* askAgain(project, asked, kept);

    return text === null ? null : (JSON.parse(text) as unknown);
  });

  /**
   * Draws something with the values that plugins give, and draws it again as
   * long as they ask for what isn't known yet.
   */
  const withAnswers = Effect.fnUntraced(function* <Drawn, Failure, Needs>(
    projectId: string,
    age: AnswerAge,
    draw: (
      give: ReturnType<typeof giveFrom>,
    ) => Effect.Effect<Drawn, Failure, Needs>,
  ) {
    const answers = new Map<string, unknown>();

    for (let round = 0; ; round += 1) {
      const unknown = new Map<string, SourceQuestion>();
      const drawn = yield* draw(
        giveFrom(includedSources, (asked) => {
          const key = keyOf(asked);

          if (!answers.has(key)) {
            unknown.set(key, asked);
          }

          return answers.get(key);
        }),
      );

      if (unknown.size === 0 || round === maximumRounds) {
        if (answers.size > 0) {
          yield* query(() =>
            db
              .delete(sourceAnswers)
              .where(
                and(
                  eq(sourceAnswers.applicationId, projectId),
                  lt(sourceAnswers.usedAt, new Date(Date.now() - keptFor)),
                ),
              ),
          );
          yield* removeUnused(projectId);
        }

        return drawn;
      }

      const project = yield* readProject(projectId);
      const found = yield* Effect.forEach(
        unknown,
        ([key, asked]) =>
          Effect.map(
            answer(project, asked, age),
            (value) => [key, value] as const,
          ),
        { concurrency: 4 },
      );

      for (const [key, value] of found) {
        answers.set(key, value);
      }
    }
  });

  /**
   * An answer for someone who builds a page. Whoever only looks gets what is
   * kept, as reading an address again is for people who can change the page.
   */
  const readAnswer = Effect.fnUntraced(function* (
    projectId: string,
    asked: SourceQuestion,
  ) {
    yield* applicationsService.requireApplication(
      projectId,
      'workspace.viewProject',
    );
    const mayAsk = yield* applicationsService
      .requireApplication(projectId, 'editor.editPages')
      .pipe(
        Effect.as(true),
        Effect.catchIf(
          (error) => error instanceof AccessDeniedError,
          () => Effect.succeed(false),
        ),
      );

    if (mayAsk) {
      return {
        answer: yield* answer(
          yield* readProject(projectId),
          asked,
          answerAges.building,
        ),
      };
    }

    const kept = yield* readKept(projectId, asked);

    return { answer: kept?.answer ? JSON.parse(kept.answer) : null };
  });

  return { withAnswers, readAnswer };
});

export class SourceAnswers extends Context.Service<SourceAnswers>()(
  '@texivora/backend/SourceAnswers',
  { make: makeSourceAnswers },
) {
  static layer = Layer.effect(SourceAnswers, SourceAnswers.make);
}
