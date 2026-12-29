import { z } from 'zod';

/** The role a project grant gives someone besides the workspace owner. */
export const projectRole = z.enum(['designer', 'editor', 'viewer']);
export type ProjectRole = z.infer<typeof projectRole>;

/** Someone's role in a project, where the workspace owner is `owner`. */
export type ProjectAccessRole = ProjectRole | 'owner';

/**
 * Everything that someone can do in a project. Each operation names the one it
 * is, and a role is a list of them.
 */
export const projectAction = z.enum([
  /** Open the project, and see what is in it. */
  'project.view',
  /** Change its settings and apps, and the plugins of its workspace. */
  'project.manage',
  /** Invite people, and choose their roles. */
  'project.share',
  /** Lock elements and lift locks, which hold for everyone who cannot. */
  'locks.edit',
  'pages.edit',
  'components.edit',
  'theme.edit',
  'images.edit',
  /** Change collections and variables, and the data to design with. */
  'data.edit',
  /** Change and publish the items that visitors see. */
  'items.edit',
  'redirects.edit',
  'site.publish',
  /** Choose the address and the domains of a site. */
  'site.address',
  'plugins.install',
]);
export type ProjectAction = z.infer<typeof projectAction>;

/** What an operation needs: one action, all of several, or any of several. */
export type RequiredActions =
  | ProjectAction
  | readonly ProjectAction[]
  | { anyOf: readonly ProjectAction[] };

/**
 * Who can read the pages of an app as they were last saved: who edits them,
 * and who has to know them to publish the site or to redirect to them.
 */
export const pageReaders = {
  anyOf: ['pages.edit', 'site.publish', 'redirects.edit'],
} as const satisfies RequiredActions;

/** What a draft of an app can change, so whoever opens one can do all of it. */
export const draftActions = [
  'pages.edit',
  'components.edit',
  'images.edit',
  'data.edit',
  'items.edit',
  'redirects.edit',
] as const satisfies readonly ProjectAction[];

/**
 * What a role that a workspace makes itself can be given. Everyone in a
 * project can open it. Managing or sharing one, and locks, stay with the
 * owner.
 */
export const grantableAction = projectAction.exclude([
  'project.view',
  'project.manage',
  'project.share',
  'locks.edit',
]);
export type GrantableAction = z.infer<typeof grantableAction>;

/** Actions that are of no use without another one, which a role needs too. */
export const actionNeeds: Partial<Record<GrantableAction, GrantableAction>> = {
  // Components are changed in the editor of pages.
  'components.edit': 'pages.edit',
  // A new address is where the site is published from then on.
  'site.address': 'site.publish',
};

/** What each role that every workspace has can do. */
const roleActions: Record<ProjectRole, readonly ProjectAction[]> = {
  designer: [
    'project.view',
    'pages.edit',
    'components.edit',
    'theme.edit',
    'images.edit',
    'data.edit',
    'items.edit',
    'redirects.edit',
    'site.publish',
    'plugins.install',
  ],
  editor: ['project.view', 'items.edit'],
  viewer: ['project.view'],
};

/** What someone with `role` can do. The workspace owner can do everything. */
export function actionsOf(role: ProjectAccessRole): readonly ProjectAction[] {
  return role === 'owner' ? projectAction.options : roleActions[role];
}

/** Whether someone who can do `granted` can do all of `actions`. */
export function allowsActions(
  granted: readonly ProjectAction[],
  actions: RequiredActions,
) {
  if (typeof actions === 'object' && 'anyOf' in actions) {
    return actions.anyOf.some((action) => granted.includes(action));
  }

  return [actions].flat().every((action) => granted.includes(action));
}

/** The roles every workspace has that can do `actions`, besides its owner. */
export function rolesWith(actions: RequiredActions) {
  return projectRole.options.filter((role) =>
    allowsActions(roleActions[role], actions),
  );
}
