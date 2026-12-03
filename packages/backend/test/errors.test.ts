import { PlatformError } from '@texivora/kernel';
import { Effect } from 'effect';
import { expect, expectTypeOf, it } from 'vite-plus/test';
import { GitHubError, StorageError } from '../src/errors';

it('keeps the cause and stays apart from errors shown to people', () => {
  const cause = new Error('private');
  const error = new StorageError(undefined, { cause });

  expect(error).toMatchObject({ name: 'StorageError', _tag: 'StorageError' });
  expect(error.cause).toBe(cause);
  expect(error.message).not.toContain('private');
  expect(error).not.toBeInstanceOf(PlatformError);
});

it('can be caught by its tag without catching others', async () => {
  function attempt(error: GitHubError | StorageError) {
    return Effect.fail(error).pipe(
      Effect.catchTag('GitHubError', () => Effect.succeed('caught')),
    );
  }

  expectTypeOf<
    Effect.Error<ReturnType<typeof attempt>>
  >().toEqualTypeOf<StorageError>();
  expect(await Effect.runPromise(attempt(new GitHubError(undefined)))).toBe(
    'caught',
  );
  expect(
    await Effect.runPromise(Effect.flip(attempt(new StorageError(undefined)))),
  ).toBeInstanceOf(StorageError);
});
