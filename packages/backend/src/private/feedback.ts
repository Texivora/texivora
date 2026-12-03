import { PayloadTooLargeError } from '@texivora/kernel';
import { Effect } from 'effect';
import { Auth } from '../auth/auth';
import { InvalidInputError } from '../errors';
import { Feedback, type FeedbackFile } from '../feedback/feedback';
import { maximumIssueLength } from '../feedback/issue';
import { feedbackReport } from '../feedback/report';
import { imageContentType, readLimited } from '../media/image-validation';
import { Actor } from '../services/actor';
import { imageResponse, rejectForeignOrigin } from './http';

const maximumUploadBytes = 20 * 1024 * 1024;

function failure(message: string, status: number) {
  return Response.json({ message }, { status });
}

async function readForm(request: Request) {
  const { bytes, isTruncated } = await readLimited(
    request.body,
    maximumUploadBytes,
  );

  if (isTruncated) {
    throw new PayloadTooLargeError(undefined);
  }

  return new Response(bytes, {
    headers: { 'content-type': request.headers.get('content-type') ?? '' },
  }).formData();
}

async function readFiles(form: FormData) {
  const files: FeedbackFile[] = [];

  for (const value of form.getAll('file') as unknown[]) {
    if (!(value instanceof File)) {
      return null;
    }

    const bytes = new Uint8Array(await value.arrayBuffer());
    const contentType = imageContentType(bytes);

    if (!contentType) {
      return null;
    }

    files.push({ name: value.name, bytes, contentType });
  }

  return files;
}

function readReport(form: FormData) {
  try {
    return feedbackReport.safeParse(JSON.parse(String(form.get('report'))));
  } catch {
    return null;
  }
}

export const handleFeedback = Effect.fnUntraced(function* (request: Request) {
  const rejected = yield* rejectForeignOrigin(request);

  if (rejected) {
    return rejected;
  }

  const auth = yield* Auth;
  const actor = yield* auth.requireUser;

  return yield* createFeedback(request).pipe(
    Effect.provideService(Actor, actor),
  );
});

const createFeedback = Effect.fnUntraced(function* (request: Request) {
  const feedback = yield* Feedback;
  yield* feedback.requireAccess;

  if (!feedback.settings) {
    return failure('Feedback is not connected to GitHub yet.', 503);
  }

  const form = yield* Effect.tryPromise({
    try: () => readForm(request),
    catch: (cause) =>
      cause instanceof PayloadTooLargeError
        ? cause
        : new InvalidInputError(undefined, { cause }),
  });
  const parsed = readReport(form);
  const files = yield* Effect.promise(() => readFiles(form));

  if (!parsed?.success || !files) {
    return failure('The feedback could not be read.', 400);
  }

  const report = parsed.data;
  const expected = report.pages.flatMap((page) => [
    ...page.files,
    ...(page.pageImage ? [page.pageImage] : []),
    ...page.annotations.flatMap((annotation) => annotation.files),
  ]);
  const names = files.map((file) => file.name);
  // Every link has a file and every file has a link.
  const hasMatchingFiles =
    new Set(names).size === names.length &&
    new Set(expected).size === names.length &&
    expected.every((name) => names.includes(name));

  if (!hasMatchingFiles) {
    return failure('The feedback files do not match the report.', 400);
  }

  if (feedback.prepareIssue(report).body.length > maximumIssueLength) {
    return failure(
      'This issue is too long. Split it into several issues.',
      413,
    );
  }

  return yield* feedback.submit(feedback.settings, report, files).pipe(
    Effect.map((issue) => Response.json(issue, { status: 201 })),
    Effect.catchTag('GitHubError', () =>
      Effect.succeed(
        failure(
          'GitHub could not create the issue. Your feedback is still saved here.',
          502,
        ),
      ),
    ),
  );
});

export const handleFeedbackFile = Effect.fnUntraced(function* (
  _request: Request,
  id: string,
  name: string,
) {
  const auth = yield* Auth;
  const actor = yield* auth.requireUser;
  const feedback = yield* Feedback;
  yield* feedback.requireAccess.pipe(Effect.provideService(Actor, actor));
  const isKnownShape =
    /^[0-9a-f]{64}$/.test(id) && /^[\w-]{1,80}\.(jpg|png|webp)$/.test(name);

  return yield* imageResponse(isKnownShape ? feedback.key(id, name) : null, {
    'content-security-policy': "default-src 'none'; sandbox",
  });
});
