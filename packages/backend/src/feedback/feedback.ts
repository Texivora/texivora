import { AccessDeniedError } from '@texivora/kernel';
import { Context, Effect, Layer } from 'effect';
import { Config } from '../config/config';
import { GitHubError } from '../errors';
import { Actor } from '../services/actor';
import { Storage } from '../services/storage';
import { openIssue } from './github';
import { createIssue } from './issue';
import type { FeedbackReport } from './report';

export type FeedbackFile = {
  name: string;
  bytes: Uint8Array;
  contentType: string;
};

const makeFeedback = Effect.gen(function* () {
  const config = yield* Config;
  const storage = yield* Storage;
  const repository = config.FEEDBACK_GITHUB_REPOSITORY;
  const appId = config.FEEDBACK_GITHUB_APP_ID;
  const installationId = config.FEEDBACK_GITHUB_INSTALLATION_ID;
  const privateKey = config.FEEDBACK_GITHUB_PRIVATE_KEY;
  const settings =
    repository && appId && installationId && privateKey
      ? { repository, appId, installationId, privateKey }
      : null;

  // Everyone signed in during local development; otherwise only the owner.
  const isAllowed = Actor.use((actor) =>
    Effect.succeed(
      config.isLocal ||
        actor.email.toLowerCase() === config.SIGNUP_OWNER_EMAIL?.toLowerCase(),
    ),
  );
  const requireAccess = isAllowed.pipe(
    Effect.flatMap((allowed) =>
      allowed ? Effect.void : Effect.fail(new AccessDeniedError(undefined)),
    ),
  );

  function key(id: string, name: string) {
    return `feedback/${id}/${name}`;
  }

  const prepareIssue = (report: FeedbackReport) =>
    createIssue(report, new URL(config.BETTER_AUTH_URL).origin);

  const submit = Effect.fnUntraced(function* (
    github: NonNullable<typeof settings>,
    report: FeedbackReport,
    files: FeedbackFile[],
  ) {
    yield* requireAccess;
    // Files first, so an issue never links to something that was not saved.
    yield* Effect.forEach(
      files,
      (file) =>
        storage.put(key(report.id, file.name), file.bytes, file.contentType),
      { concurrency: 4, discard: true },
    );

    const issue = yield* Effect.tryPromise({
      try: () => openIssue(github, report.id, prepareIssue(report)),
      catch: (cause) => new GitHubError(undefined, { cause }),
    });
    yield* storage.put(
      `feedback-issues/${github.repository}/${issue.number}.json`,
      new TextEncoder().encode(
        JSON.stringify(files.map((file) => key(report.id, file.name))),
      ),
      'application/json',
    );

    if (issue.isClosed) {
      yield* Effect.forEach(
        files,
        (file) => storage.remove(key(report.id, file.name)),
        { concurrency: 4, discard: true },
      );
      yield* storage.remove(
        `feedback-issues/${github.repository}/${issue.number}.json`,
      );
    }

    return { number: issue.number, url: issue.url };
  });

  return { settings, isAllowed, requireAccess, prepareIssue, submit, key };
});

export class Feedback extends Context.Service<Feedback>()(
  '@texivora/backend/Feedback',
  { make: makeFeedback },
) {
  static layer = Layer.effect(Feedback, Feedback.make);
}
