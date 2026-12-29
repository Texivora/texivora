import { defineViews } from '@texivora/plugin-sdk-react';
import { ElementLock, ElementMark } from './element-lock';
import { permissions } from './index';
import { RoleChoice, RoleName, RoleSummary } from './role-of-person';
import { RolesScreen } from './roles-screen';

export const views = defineViews(permissions, {
  rolesScreen: RolesScreen,
  roleChoice: RoleChoice,
  roleName: RoleName,
  roleSummary: RoleSummary,
  elementLock: ElementLock,
  elementMark: ElementMark,
});
