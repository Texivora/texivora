import { Effect } from 'effect';
import { z } from 'zod';
import { Config } from '../config/config';
import { InvalidInputError } from '../errors';
import { readLimited } from '../media/image-validation';
import { Storage } from '../services/storage';

const closedIssue = z.object({
  action: z.literal('closed'),
  repository: z.object({ full_name: z.string() }),
  issue: z.object({
    number: z.number().int().positive(),
    state: z.literal('closed'),
  }),
});
const storedFiles = z.array(
  z.string().regex(/^feedback\/[0-9a-f]{64}\/[\w-]{1,80}\.(jpg|png|webp)$/),
);

async function verifySignature(
  secret: string,
  header: string,
  bytes: Uint8Array,
) {
  if (!/^sha256=[0-9a-f]{64}$/.test(header)) {
    return false;
  }

  const signature = Uint8Array.from(
    header.slice(7).match(/../g) ?? [],
    (value) => Number.parseInt(value, 16),
  );
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify'],
  );

  return crypto.subtle.verify('HMAC', key, signature, new Uint8Array(bytes));
}

export const handleFeedbackWebhook = Effect.fnUntraced(function* (
  request: Request,
) {
  const config = yield* Config;
  const secret = config.FEEDBACK_GITHUB_WEBHOOK_SECRET;

  if (!secret || !config.FEEDBACK_GITHUB_REPOSITORY) {
    return new Response(null, { status: 503 });
  }

  const { bytes, isTruncated } = yield* Effect.tryPromise({
    try: () => readLimited(request.body, 1024 * 1024),
    catch: (cause) => new InvalidInputError(undefined, { cause }),
  });

  if (isTruncated) {
    return new Response(null, { status: 413 });
  }

  const isValid = yield* Effect.promise(() =>
    verifySignature(
      secret,
      request.headers.get('x-hub-signature-256') ?? '',
      bytes,
    ),
  );

  if (!isValid) {
    return new Response(null, { status: 401 });
  }

  if (request.headers.get('x-github-event') !== 'issues') {
    return new Response(null, { status: 204 });
  }

  const payload = yield* Effect.try({
    try: () => JSON.parse(new TextDecoder().decode(bytes)) as unknown,
    catch: (cause) => new InvalidInputError(undefined, { cause }),
  });
  const parsed = closedIssue.safeParse(payload);

  if (
    !parsed.success ||
    parsed.data.repository.full_name !== config.FEEDBACK_GITHUB_REPOSITORY
  ) {
    return new Response(null, { status: 204 });
  }

  const storage = yield* Storage;
  const manifestKey = `feedback-issues/${config.FEEDBACK_GITHUB_REPOSITORY}/${parsed.data.issue.number}.json`;
  const manifest = yield* storage.get(manifestKey);

  if (!manifest) {
    return new Response(null, { status: 204 });
  }

  const files = yield* Effect.tryPromise({
    try: async () => storedFiles.parse(await manifest.json()),
    catch: (cause) => new InvalidInputError(undefined, { cause }),
  });
  // Keep the manifest until all deletes succeed, so redelivery retries partial failures.
  yield* Effect.forEach(files, (key) => storage.remove(key), {
    concurrency: 4,
    discard: true,
  });
  yield* storage.remove(manifestKey);

  return new Response(null, { status: 204 });
});
