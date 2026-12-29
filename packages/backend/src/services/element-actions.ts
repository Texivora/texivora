import { editor } from '@texivora/editor-plugin';
import { type IconDrawing, pluginAction } from '@texivora/kernel';
import {
  changesSetting,
  contributionsTo,
  type Plugin,
} from '@texivora/plugin-sdk';
import { theme } from '@texivora/theme-plugin';
import { z } from 'zod';

/** What an element does with a plugin, by the name that pages have for it. */
export const elementAction = pluginAction.extend({
  name: z.string(),
  description: z.string(),
});

export type ElementAction = z.infer<typeof elementAction>;

/**
 * What the element actions of a plugin do, with their icons drawn. One that
 * changes a setting that sites do not have is left out.
 */
export function elementActionsOf(
  plugin: Plugin,
  icons: Record<string, IconDrawing> = {},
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
