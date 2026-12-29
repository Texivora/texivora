import { actionNeeds, grantableAction } from '@texivora/kernel';
import { allowedActions, roleInput } from '@texivora/permissions-plugin';
import { z } from 'zod';
import { Roles } from '../../services/roles';
import { define } from './define';

const listInput = z.strictObject({ workspaceId: z.string().min(1) });
const roleValues = roleInput(grantableAction).refine((role) => {
  const actions = allowedActions(role, grantableAction.options);

  return actions.every((action) => {
    const needed = actionNeeds[action];

    return !needed || actions.includes(needed);
  });
}, 'An action needs another one that the role cannot do.');
const createInput = listInput.extend({ role: roleValues });
const deleteInput = listInput.extend({ roleId: z.uuid() });
const updateInput = deleteInput.extend({ role: roleValues });

export const roles = {
  list: define
    .member('roles.list')
    .input(listInput)
    .run(({ workspaceId }) =>
      Roles.use((service) => service.listRoles(workspaceId)),
    ),
  create: define
    .member('role.create')
    .input(createInput)
    .run(({ workspaceId, role }) =>
      Roles.use((service) => service.createRole(workspaceId, role)),
    ),
  update: define
    .member('role.update')
    .input(updateInput)
    .run(({ workspaceId, roleId, role }) =>
      Roles.use((service) => service.updateRole(workspaceId, roleId, role)),
    ),
  delete: define
    .member('role.delete')
    .input(deleteInput)
    .run(({ workspaceId, roleId }) =>
      Roles.use((service) => service.deleteRole(workspaceId, roleId)),
    ),
};
