import { z } from 'zod';
import { AccessDeniedError } from './errors';

/** The role a project grant gives someone besides the workspace owner. */
export const projectRole = z.enum(['designer', 'editor', 'viewer']);
export type ProjectRole = z.infer<typeof projectRole>;

/** Someone's role in a project, where the workspace owner is `owner`. */
export type ProjectAccessRole = ProjectRole | 'owner';

/**
 * What an operation needs: `read` the project, edit its `content`, `design`
 * its pages, theme, assets and releases, `share` it, or `manage` its settings
 * and parts.
 */
export type ApplicationPermission =
  | 'read'
  | 'content'
  | 'design'
  | 'share'
  | 'manage';

export type ApplicationAccess = {
  isWorkspaceOwner: boolean;
  applicationRole: ProjectRole | null;
};

const rolePermissions: Record<ProjectRole, readonly ApplicationPermission[]> = {
  designer: ['read', 'content', 'design'],
  editor: ['read', 'content'],
  viewer: ['read'],
};

/** The grant roles that give `permission`; the workspace owner has them all. */
export function rolesWith(permission: ApplicationPermission) {
  return projectRole.options.filter((role) =>
    rolePermissions[role].includes(permission),
  );
}

/** Whether someone with `role` in a project has `permission` in it. */
export function roleAllows(
  role: ProjectAccessRole,
  permission: ApplicationPermission,
) {
  return role === 'owner' || rolePermissions[role].includes(permission);
}

export function authorizeApplication(
  access: ApplicationAccess,
  permission: ApplicationPermission,
) {
  if (
    access.isWorkspaceOwner ||
    (access.applicationRole !== null &&
      roleAllows(access.applicationRole, permission))
  ) {
    return;
  }

  throw new AccessDeniedError(undefined);
}
