import { z } from 'zod';
import { AccessDeniedError } from './errors';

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

/** What an operation needs: one action, or all of several. */
export type RequiredActions = ProjectAction | readonly ProjectAction[];

/** What a draft of an app can change, so whoever opens one can do all of it. */
export const draftActions = [
  'pages.edit',
  'components.edit',
  'images.edit',
  'data.edit',
  'items.edit',
  'redirects.edit',
] as const satisfies readonly ProjectAction[];

export type ApplicationAccess = {
  isWorkspaceOwner: boolean;
  applicationRole: ProjectRole | null;
};

/** What each role can do. The owner of the workspace can do everything. */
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

/** Whether someone with `role` in a project can do all of `actions` in it. */
export function roleAllows(role: ProjectAccessRole, actions: RequiredActions) {
  return (
    role === 'owner' ||
    [actions].flat().every((action) => roleActions[role].includes(action))
  );
}

/** The grant roles that can do `actions`; the workspace owner always can. */
export function rolesWith(actions: RequiredActions) {
  return projectRole.options.filter((role) => roleAllows(role, actions));
}

export function authorizeApplication(
  access: ApplicationAccess,
  actions: RequiredActions,
) {
  if (
    access.isWorkspaceOwner ||
    (access.applicationRole !== null &&
      roleAllows(access.applicationRole, actions))
  ) {
    return;
  }

  throw new AccessDeniedError(undefined);
}
