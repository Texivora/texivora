import { z } from 'zod';
import { iconDrawing } from './icons';
import { nodeActions } from './node-actions';
import type { PageAction } from './page-actions';
import type { PageNode } from './pages';
import { type ColorScheme, colorScheme, type ThemeScheme } from './theme';

/**
 * What an action of a plugin does, with what its icons draw. A plugin can name
 * any setting; these are the ones that sites have.
 */
export const pluginAction = z.strictObject({
  label: z.string(),
  setting: z.literal('colorScheme'),
  /** In the order that pressing goes through them. */
  options: z
    .array(
      z.strictObject({
        value: colorScheme,
        label: z.string(),
        icon: iconDrawing.optional(),
      }),
    )
    .min(1),
});

export type PluginAction = z.infer<typeof pluginAction>;

type PluginActionRef = Extract<PageAction, { type: 'plugin' }>;

/** Names an action of any plugin, to look up what it does by. */
export function pluginActionKey({
  plugin,
  action,
}: Pick<PluginActionRef, 'plugin' | 'action'>) {
  return `${plugin}/${action}`;
}

/** The actions of plugins that elements have, by their key, each once. */
export function usedPluginActions({ nodes }: { nodes: readonly PageNode[] }) {
  return [
    ...new Set(
      nodes
        .flatMap(nodeActions)
        .flatMap((action) =>
          action.type === 'plugin' ? [pluginActionKey(action)] : [],
        ),
    ),
  ];
}

/** What something goes through, in its order. */
type Choice<Option> = { options: readonly Option[] };

/** Which of the options a site shows now, if it is one of them. */
export function chosenOption<Option extends { value: ColorScheme }>(
  { options }: Choice<Option>,
  site: ColorScheme,
  device: ThemeScheme,
) {
  return (
    options.find(({ value }) => value === site) ??
    options.find(({ value }) => site === 'system' && value === device)
  );
}

/** The option that pressing an element chooses: the one after the chosen. */
export function nextOption<Option extends { value: ColorScheme }>(
  action: Choice<Option>,
  site: ColorScheme,
  device: ThemeScheme,
) {
  const { options } = action;
  const chosen = chosenOption(action, site, device);

  return options[(chosen ? options.indexOf(chosen) + 1 : 0) % options.length]!;
}
