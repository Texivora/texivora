import { mutationOptions } from '@tanstack/react-query';
import { type AnyFormValues, loadPlugin } from '@texivora/plugin-sdk';
import { z } from 'zod';
import { changePlugin } from '../../../../server/functions';
import { refreshChangedPack } from './icon-packs';
import type { ProjectPlugin } from './plugins';

type EditedPlugin = {
  /** What the plugin itself lets its owner change. */
  plugin: AnyFormValues;
  /** Whether every project of the workspace can use it, also later ones. */
  everywhere: boolean;
  projects: string[];
};

/** The form for a plugin: what it asks for, and which projects can use it. */
export function pluginForm(
  { definition, projects }: NonNullable<ProjectPlugin['editable']>,
  workspaceProjects: readonly { id: string }[],
) {
  const { fields, schema, values } = loadPlugin(
    JSON.parse(definition),
  ).editForm();
  const defaultValues: EditedPlugin = {
    plugin: values,
    everywhere: projects === null,
    // Only those that are still there.
    projects: workspaceProjects
      .map(({ id }) => id)
      .filter((id) => projects?.includes(id)),
  };

  return {
    fields,
    defaultValues,
    schema: z
      .object({
        plugin: schema,
        everywhere: z.boolean(),
        projects: z.array(z.string()),
      })
      .refine(({ everywhere, projects }) => everywhere || projects.length > 0, {
        path: ['projects'],
        error: 'Choose at least one project.',
      }),
  };
}

/** Saves what the owner of a workspace changed about one of its plugins. */
export function changePluginMutationOptions(
  projectId: string,
  pluginId: string,
) {
  return mutationOptions({
    mutationFn: ({ plugin, everywhere, projects }: EditedPlugin) =>
      changePlugin({
        data: {
          projectId,
          pluginId,
          changes: {
            details: plugin,
            projects: everywhere ? null : projects,
          },
        },
      }),
    onSuccess: refreshChangedPack,
  });
}
