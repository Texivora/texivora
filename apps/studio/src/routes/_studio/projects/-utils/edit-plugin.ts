import { mutationOptions } from '@tanstack/react-query';
import { z } from 'zod';
import { changePlugin } from '../../../../server/functions';
import type { ProjectPlugin } from './plugins';
import { packCredits, packName } from './svg-files';

const editedPlugin = z.object({
  name: packName,
  description: z
    .string()
    .trim()
    .max(300, 'Use up to 300 characters for the description.'),
  /** Whether every project of the workspace can use it, also later ones. */
  everywhere: z.boolean(),
  projects: z.array(z.string()),
});

/** What the form of a plugin has to hold, which says who made it or not. */
export function pluginForm(hasCredits: boolean) {
  const credits = hasCredits
    ? packCredits
    : z.object({
        author: z.string(),
        license: z.string(),
        website: z.string(),
      });

  return editedPlugin
    .extend(credits.shape)
    .refine(({ everywhere, projects }) => everywhere || projects.length > 0, {
      path: ['projects'],
      error: 'Choose at least one project.',
    });
}

type PluginValues = z.infer<ReturnType<typeof pluginForm>>;

/** What the form starts with, for projects that are still there. */
export function pluginValues(
  { name }: Pick<ProjectPlugin, 'name'>,
  { description, credits, projects }: NonNullable<ProjectPlugin['editable']>,
  workspaceProjects: readonly { id: string }[],
): PluginValues {
  const known = workspaceProjects.map(({ id }) => id);

  return {
    name,
    description,
    author: credits?.author ?? '',
    license: credits?.license.name ?? '',
    website: credits?.license.url ?? '',
    everywhere: projects === null,
    projects: known.filter((id) => projects?.includes(id)),
  };
}

/** Saves what the owner of a workspace changed about one of its plugins. */
export function changePluginMutationOptions(
  projectId: string,
  pluginId: string,
  hasCredits: boolean,
) {
  return mutationOptions({
    mutationFn: ({
      name,
      description,
      author,
      license,
      website,
      everywhere,
      projects,
    }: PluginValues) =>
      changePlugin({
        data: {
          projectId,
          pluginId,
          changes: {
            name,
            description,
            ...(hasCredits && {
              credits: { author, license: { name: license, url: website } },
            }),
            projects: everywhere ? null : projects,
          },
        },
      }),
    // Other projects of the workspace show it too.
    onSuccess: (_data, _values, _result, { client }) =>
      Promise.all([
        client.invalidateQueries({ queryKey: ['plugins'] }),
        client.invalidateQueries({ queryKey: ['icons'] }),
      ]),
  });
}
