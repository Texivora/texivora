import { pluginInstallations } from '@texivora/database/schema';
import { editor } from '@texivora/editor-plugin';
import {
  type PageDocument,
  type PluginAction,
  pluginAction,
  pluginActionKey,
  usedPluginActions,
} from '@texivora/kernel';
import {
  changesSetting,
  contributionsTo,
  type Plugin,
} from '@texivora/plugin-sdk';
import { theme } from '@texivora/theme-plugin';
import { and, eq, inArray } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { Database } from './database';
import { type IncludedPlugin, includedPlugins } from './included-plugins';

/**
 * What the element actions of a plugin do, with their icons drawn. One that
 * changes a setting that sites do not have is left out.
 */
export function elementActionsOf(
  plugin: Plugin,
  icons: IncludedPlugin['icons'] = {},
) {
  if (plugin.type !== 'feature') {
    return [];
  }

  return contributionsTo(plugin, editor, 'elementActions').flatMap(
    ({ key, value: { label, description, does } }) => {
      if (!changesSetting(plugin, does, theme, 'colorScheme')) {
        return [];
      }

      const { data } = pluginAction.safeParse({
        label,
        setting: 'colorScheme',
        options: does.options.map(({ value, label, icon }) => {
          const drawing = icon && icons[icon];

          return { value, label, ...(drawing && { icon: drawing }) };
        }),
      });

      /** Pages name it by its key. */
      return data ? [{ ...data, name: key, description }] : [];
    },
  );
}

const makePluginActions = Effect.gen(function* () {
  const { db, query } = yield* Database;

  /**
   * What the actions of plugins do that these pages have, by their key. One
   * whose plugin the project does not have is left out.
   */
  const readActions = Effect.fnUntraced(function* (
    projectId: string,
    documents: readonly Pick<PageDocument, 'nodes'>[],
  ) {
    const found = new Map<string, PluginAction>();
    const used = new Set(documents.flatMap(usedPluginActions));

    if (used.size === 0) {
      return found;
    }

    const installed = yield* query(() =>
      db
        .select({
          id: pluginInstallations.pluginId,
          version: pluginInstallations.releaseVersion,
        })
        .from(pluginInstallations)
        .where(
          and(
            eq(pluginInstallations.applicationId, projectId),
            inArray(
              pluginInstallations.pluginId,
              includedPlugins.map(({ id }) => id),
            ),
          ),
        ),
    );

    for (const { id, version, plugin, icons } of includedPlugins) {
      if (
        !installed.some(
          (installation) =>
            installation.id === id && installation.version === version,
        )
      ) {
        continue;
      }

      for (const { name, description: _, ...action } of elementActionsOf(
        plugin,
        icons,
      )) {
        const key = pluginActionKey({ plugin: id, action: name });

        if (used.has(key)) {
          found.set(key, action);
        }
      }
    }

    return found;
  });

  return { readActions };
});

export class PluginActions extends Context.Service<PluginActions>()(
  '@texivora/backend/PluginActions',
  { make: makePluginActions },
) {
  static layer = Layer.effect(PluginActions, PluginActions.make);
}
