import { pluginInstallations } from '@texivora/database/schema';
import {
  type IconDrawing,
  type PageDocument,
  type PluginAction,
  pluginAction,
  pluginActionKey,
  usedPluginActions,
} from '@texivora/kernel';
import type { LoadedPlugin, Plugin } from '@texivora/plugin-sdk';
import { icons, themeToggle } from '@texivora/theme-toggle-plugin';
import { and, eq, inArray } from 'drizzle-orm';
import { Context, Effect, Layer } from 'effect';
import { Database } from './database';

type IncludedPlugin = {
  id: string;
  /** Projects keep the version that they installed. */
  version: string;
  plugin: Plugin & Pick<LoadedPlugin, 'describe'>;
  /** What the icons that it names draw. */
  icons: Record<string, IconDrawing>;
};

/**
 * The plugins that come with Texivora, which any project can install. To
 * change what one does, add its new version before the old one, which stays for
 * the projects that installed it.
 */
export const includedPlugins: readonly IncludedPlugin[] = [
  {
    id: '04681cd5-bbb9-458a-ad5e-b558c5611fb7',
    version: '0.1.0',
    plugin: themeToggle,
    icons,
  },
];

/** The newest version of each, for projects that install it now. */
export const newestIncluded = includedPlugins.filter(
  ({ id }, index) =>
    includedPlugins.findIndex((plugin) => plugin.id === id) === index,
);

/**
 * What the element actions of a plugin do, with their icons drawn. One for a
 * setting or value that sites do not have is left out.
 */
export function elementActionsOf(
  plugin: Plugin,
  icons: IncludedPlugin['icons'] = {},
) {
  const actions =
    plugin.type === 'feature'
      ? Object.entries(plugin.elementActions ?? {})
      : [];

  return actions.flatMap(([name, { label, description, setting, options }]) => {
    const { data } = pluginAction.safeParse({
      label,
      setting,
      options: options.map(({ value, label, icon }) => {
        const drawing = icon && icons[icon];

        return { value, label, ...(drawing && { icon: drawing }) };
      }),
    });

    /** Pages name it by its name. */
    return data ? [{ ...data, name, description }] : [];
  });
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
