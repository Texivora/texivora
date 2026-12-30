import { editor } from '@texivora/editor-plugin';
import {
  type PageDocument,
  type PageSettings,
  pageSettings,
} from '@texivora/kernel';
import { contributionsTo } from '@texivora/plugin-sdk';
import { Effect } from 'effect';
import { z } from 'zod';
import { includedServers } from './included-servers';
import { parseInput } from './input';

/** What each plugin lets people set of a page, by the plugin's name. */
const settable = new Map(
  includedServers.flatMap(({ name, plugin }) =>
    contributionsTo(plugin, editor, 'pageSettings').map(
      ({ value }) => [name, value] as const,
    ),
  ),
);

/** What of a page's settings to change, for agents. The rest stays. */
export const pageSettingChanges = z
  .strictObject(
    Object.fromEntries(
      [...settable].map(([name, { title, values }]) => [
        name,
        values.optional().describe(title),
      ]),
    ),
  )
  .transform((changes) => changes as PageSettings);

/** Adds changes to the settings that a page has. */
export function withSettings(
  document: PageDocument,
  changes: PageSettings = {},
): PageDocument {
  const settings = Object.fromEntries(
    Object.entries(changes).map(([name, values]) => [
      name,
      { ...document.settings?.[name], ...values },
    ]),
  );

  return { ...document, settings: { ...document.settings, ...settings } };
}

/**
 * A page with its settings as their plugins accept them, without empty ones.
 * Those of a plugin that is not there can only stay as they are.
 */
export const checkedSettings = Effect.fnUntraced(function* (
  { settings: given = {}, ...document }: PageDocument,
  previous?: PageDocument,
) {
  const settings = {
    // Who saves the page may not know that it has these.
    ...Object.fromEntries(
      Object.entries(previous?.settings ?? {}).filter(
        ([name]) => !settable.has(name),
      ),
    ),
    ...given,
  };
  const kept = yield* Effect.forEach(
    Object.entries(settings),
    Effect.fnUntraced(function* ([name, values]) {
      const before = previous?.settings?.[name];
      const plugin = settable.get(name);

      if (!plugin) {
        return [name, before ?? {}] as const;
      }

      const parsed = (yield* parseInput(
        plugin.values,
        values,
      )) as PageSettings[string];

      return [
        name,
        Object.fromEntries(
          Object.entries(parsed).filter(
            ([, value]) => value !== undefined && value !== '',
          ),
        ),
      ] as const;
    }),
  );
  const filled = kept.filter(([, values]) => Object.keys(values).length > 0);
  // Together with those that stay, they can be more than a page can have.
  const all = yield* parseInput(pageSettings, Object.fromEntries(filled));

  const checked: PageDocument = {
    ...document,
    ...(filled.length > 0 && { settings: all }),
  };

  return checked;
});

/** The IDs of the images that the settings of a page use. */
export function settingImages({
  settings = {},
}: Pick<PageDocument, 'settings'>) {
  return Object.entries(settings).flatMap(([name, values]) =>
    (settable.get(name)?.images ?? []).flatMap((key) => {
      const value = values[key];

      return typeof value === 'string' && value ? [value] : [];
    }),
  );
}

/** What differs between the settings of two pages, in words for people. */
export function changedSettings(before: PageDocument, after: PageDocument) {
  return [...settable].flatMap(([name, { values, images = [] }]) =>
    Object.entries(values.shape).flatMap(([key, schema]) => {
      const [old, now] = [before, after].map(({ settings }) =>
        String(settings?.[name]?.[key] ?? ''),
      ) as [string, string];
      const isImage = images.includes(key);

      return old === now
        ? []
        : [
            {
              label: (schema as z.ZodType).meta()?.title ?? key,
              // The ID of an image tells people nothing.
              before: isImage && old ? 'An image' : old,
              after: isImage && now ? 'Another image' : now,
            },
          ];
    }),
  );
}
