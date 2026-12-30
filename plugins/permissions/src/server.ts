import { defineServer, type TableReader } from '@texivora/plugin-sdk';
import { fromDrizzle } from '@texivora/plugin-sdk-drizzle/sqlite';
import { permissions, type Role } from './index';
import { accessWith, defaultRoles } from './roles';
import { roles as rolesTable } from './tables';

const maximumRoles = 50;
const stored = fromDrizzle(rolesTable);

/** The roles of the workspace itself, or only those with these IDs. */
async function findRoles(
  roles: TableReader<typeof stored>,
  ids?: readonly string[],
): Promise<Role[]> {
  const found = await roles.find({
    ...(ids && { where: { id: { anyOf: ids } } }),
    orderBy: 'name',
    limit: maximumRoles,
  });

  return found.map((role) => ({ ...role, isDefault: false }));
}

const permissionsServer = defineServer(permissions, {
  tables: { roles: stored },
  queries: {
    roles: async ({ tables }) => [
      ...defaultRoles,
      ...(await findRoles(tables.roles)),
    ],
    access: async ({ tables }, { grants }) => {
      const own = new Set(
        grants
          .map(({ role }) => role)
          .filter((id) => !defaultRoles.some((role) => role.id === id)),
      );
      // Most people only have a default one, which needs no look at the table.
      const roles = own.size
        ? [...defaultRoles, ...(await findRoles(tables.roles, [...own]))]
        : defaultRoles;

      return grants.flatMap(({ projectId, role: id }) => {
        const role = roles.find((candidate) => candidate.id === id);

        // Without its role, as after it was deleted, nothing is allowed.
        return role ? [accessWith(role, projectId)] : [];
      });
    },
  },
  actions: {
    saveRole: async ({ tables, commit }, { id, ...draft }) => {
      const own = await findRoles(tables.roles);

      if (id !== undefined && !own.some((role) => role.id === id)) {
        throw new permissions.errors.saveRole('This role was deleted.');
      }

      const others = [...defaultRoles, ...own].filter((role) => role.id !== id);

      if (
        others.some(
          ({ name }) => name.toLowerCase() === draft.name.toLowerCase(),
        )
      ) {
        throw new permissions.errors.saveRole(
          'There is already a role with this name. Choose another one.',
        );
      }

      if (id === undefined && own.length >= maximumRoles) {
        throw new permissions.errors.saveRole(
          `A workspace can have up to ${maximumRoles} roles of its own.`,
        );
      }

      await commit((tables) => [
        id === undefined
          ? tables.roles.insert(draft)
          : tables.roles.update({ id }, draft),
      ]);
    },
    deleteRole: async ({ commit }, { id }) => {
      await commit((tables) => [tables.roles.delete({ id })]);
    },
  },
});

/** What the backend runs. Every workspace has it, as its people need roles. */
export const server = {
  id: 'permissions',
  name: 'permissions',
  isBuiltIn: true,
  plugin: permissions,
  server: permissionsServer,
  tables: { roles: rolesTable },
};
