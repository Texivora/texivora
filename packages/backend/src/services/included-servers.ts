import type { ExecutionHost, FeaturePlugin } from '@texivora/plugin-sdk';
import type { DrizzleStorageOptions } from '@texivora/plugin-sdk-drizzle/sqlite';
import { Context, Layer } from 'effect';

type Tables = DrizzleStorageOptions<unknown, Record<string, never>>['tables'];

/** What a plugin that comes with Texivora runs on the server. */
export type IncludedServer = {
  /** Of a plugin that is `isBuiltIn`, the name of its folder. */
  id: string;
  /**
   * Works in every workspace without being installed, and nobody can remove it.
   */
  isBuiltIn?: boolean;
  /** Goes before its queries and actions, such as `notes.create`. */
  name: string;
  plugin: FeaturePlugin;
  server: {
    execute(
      request: unknown,
      host: ExecutionHost<Record<string, never>>,
    ): Promise<unknown>;
  };
  /** Where its rows are, by the name that its code uses. */
  tables: Tables;
  /**
   * The query that lets someone get what is in its files. Without it, nobody
   * gets them, as they can hold something that is for the plugin alone.
   */
  filesNeed?: string;
};

export const includedServers: readonly IncludedServer[] = Object.values(
  import.meta.glob<IncludedServer>('../../../../plugins/*/src/server.ts', {
    eager: true,
    import: 'server',
  }),
);

/**
 * The server code of the plugins that come with Texivora. Each one has it in
 * `plugins/<name>/src/server.ts`, so adding a plugin changes nothing here.
 */
export class IncludedServers extends Context.Service<
  IncludedServers,
  readonly IncludedServer[]
>()('@texivora/backend/IncludedServers') {
  static layer = Layer.succeed(IncludedServers, includedServers);
}
