import { defineViews } from '@texivora/plugin-sdk-react';
import { AccessMark, ElementAccess, PageAccess, PageMark } from './access';
import { ElementLock, LockMark } from './element-lock';
import { permissions } from './index';
import { RoleChoice, RoleName, RoleSummary } from './role-of-person';
import { RolesScreen } from './roles-screen';

export const views = defineViews(permissions, {
  rolesScreen: RolesScreen,
  roleChoice: RoleChoice,
  roleName: RoleName,
  roleSummary: RoleSummary,
  elementLock: ElementLock,
  lockMark: LockMark,
  elementAccess: ElementAccess,
  accessMark: AccessMark,
  pageAccess: PageAccess,
  pageMark: PageMark,
});
