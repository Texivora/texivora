import { defineViews } from '@texivora/plugin-sdk-react';
import { permissions } from './index';
import { RoleChoice, RoleName, RoleSummary } from './role-of-person';
import { RolesScreen } from './roles-screen';

export const views = defineViews(permissions, {
  rolesScreen: RolesScreen,
  roleChoice: RoleChoice,
  roleName: RoleName,
  roleSummary: RoleSummary,
});
