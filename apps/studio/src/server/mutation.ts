import '@tanstack/react-start/server-only';
import type { Database } from '@texivora/database';
import { mutationChecks } from '@texivora/database/schema';
import { AccessDeniedError } from '@texivora/kernel';
import { eq, type SQL } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';

export async function commitMutation<
  T extends readonly [BatchItem<'sqlite'>, ...BatchItem<'sqlite'>[]],
>(db: Database, authorized: SQL, statements: T) {
  const id = crypto.randomUUID();

  try {
    return await db.batch([
      db.insert(mutationChecks).values({ id, allowed: authorized }),
      ...statements,
      db.delete(mutationChecks).where(eq(mutationChecks.id, id)),
    ]);
  } catch (error) {
    const message =
      error instanceof Error
        ? `${error.message} ${error.cause instanceof Error ? error.cause.message : ''}`
        : '';

    if (message.includes('mutation_authorized')) {
      throw new AccessDeniedError(undefined);
    }

    throw error;
  }
}
