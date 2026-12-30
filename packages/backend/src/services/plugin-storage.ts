import { AccessDeniedError } from '@texivora/kernel';
import {
  type ExecutionContext,
  PermissionDeniedError,
} from '@texivora/plugin-sdk';
import {
  type DrizzleStorageOptions,
  drizzleStorage,
} from '@texivora/plugin-sdk-drizzle/sqlite';
import type { SQL } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';
import { Effect } from 'effect';
import type { Database } from './database';

interface PluginStorageOptions {
  tables: DrizzleStorageOptions<unknown, Record<string, never>>['tables'];
  scope: ExecutionContext['scope'];
  /** Whether the actor may still use this action, checked in every write. */
  authorized: SQL;
  /** Records the action, in the same write. */
  audit: () => BatchItem<'sqlite'>;
}

/** Keeps the rows of a plugin, for one call. It only reaches those of the scope. */
export function pluginStorage(
  database: Database['Service'],
  { tables, scope, authorized, audit }: PluginStorageOptions,
) {
  return drizzleStorage({
    db: database.db,
    tables,
    scope,
    write: (steps) =>
      Effect.runPromise(
        database.commitSteps(authorized, steps, audit()).pipe(
          Effect.mapError((error) =>
            // The plugin's own copy of the SDK knows this one.
            error instanceof AccessDeniedError
              ? new PermissionDeniedError()
              : error,
          ),
        ),
      ),
  });
}
