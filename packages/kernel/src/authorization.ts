import { AccessDeniedError } from './errors';

export type ApplicationPermission = 'read' | 'manage' | 'share';
export type ApplicationAccess = {
  isWorkspaceOwner: boolean;
  applicationRole: 'client' | null;
};

export function authorizeApplication(
  access: ApplicationAccess,
  permission: ApplicationPermission,
) {
  if (
    access.isWorkspaceOwner ||
    (permission === 'read' && access.applicationRole === 'client')
  ) {
    return;
  }

  throw new AccessDeniedError(undefined);
}
