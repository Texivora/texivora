import { z } from 'zod';

/**
 * Everything that Texivora itself checks in a project, by the names of the
 * plugins that define it. Who can do which is up to the plugins that decide it.
 */
export const projectAction = z.enum([
  /** Open the project, and see what is in it. */
  'workspace.viewProject',
  /** Change its settings and apps, and the plugins of its workspace. */
  'workspace.manageProject',
  /** Invite people, and choose their roles. */
  'workspace.shareProject',
  'editor.editPages',
  /** Change what pages say and show, and not how they look. */
  'editor.editContent',
  'editor.editComponents',
  'theme.edit',
  'editor.editImages',
  /** Change collections and variables, and the data to design with. */
  'editor.editData',
  /** Change and publish the items that visitors see. */
  'editor.editItems',
  'workspace.editRedirects',
  'workspace.publishSite',
  /** Choose the address and the domains of a site. */
  'workspace.setSiteAddress',
  'workspace.installPlugins',
]);
export type ProjectAction = z.infer<typeof projectAction>;

/** What an operation needs: one action, all of several, or any of them. */
export type NeededActions<Action extends string = string> =
  | Action
  | readonly Action[]
  | { anyOf: readonly Action[] };

export type RequiredActions = NeededActions<ProjectAction>;

/**
 * What only the owner of the workspace can do. No plugin can give it to anyone
 * else, as they could then give themselves everything.
 */
export const ownerActions = [
  'workspace.manageProject',
  'workspace.shareProject',
] as const satisfies readonly ProjectAction[];

/** What a draft of an app can change, so whoever opens one can do all of it. */
export const draftActions = [
  'editor.editPages',
  'editor.editComponents',
  'editor.editImages',
  'editor.editData',
  'editor.editItems',
  'workspace.editRedirects',
] as const satisfies readonly ProjectAction[];

/** What someone has to be able to do for each kind of change of an agent. */
export const agentChangeActions = {
  app: 'workspace.manageProject',
  edits: draftActions,
  theme: 'theme.edit',
  plugin: 'workspace.installPlugins',
} as const satisfies Record<string, RequiredActions>;

/** Who can change the words and images of pages, as whoever designs them can. */
export const contentEditors = {
  anyOf: ['editor.editPages', 'editor.editContent'],
} as const satisfies RequiredActions;

/** Who needs to know which pages an app has. */
export const pageReaders = {
  anyOf: [
    ...contentEditors.anyOf,
    'workspace.publishSite',
    'workspace.editRedirects',
  ],
} as const satisfies RequiredActions;

/** Who can look back at what changed in a project, as whoever changes it can. */
export const activityReaders = {
  anyOf: projectAction.options.filter(
    (action) => action !== 'workspace.viewProject',
  ),
} as const satisfies RequiredActions;

/** Whether someone who `can` do some things can do what is needed. */
export function canDo(
  can: (action: string) => boolean,
  needed: NeededActions,
): boolean {
  if (typeof needed === 'string') {
    return can(needed);
  }

  return 'anyOf' in needed ? needed.anyOf.some(can) : needed.every(can);
}

/** The same for a list of the actions that someone can do. */
export function allowsActions(
  granted: readonly string[],
  needed: RequiredActions,
) {
  return canDo((action) => granted.includes(action), needed);
}
