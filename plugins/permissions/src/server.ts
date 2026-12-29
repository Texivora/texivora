import {
  defineServer,
  type ExecutionContext,
  type TableReader,
} from '@texivora/plugin-sdk';
import { fromDrizzle } from '@texivora/plugin-sdk-drizzle/sqlite';
import { permissions, type Role } from './index';
import { accessWith, defaultRoles } from './roles';
import { isSameRule } from './rules';
import { roles as rolesTable, rules as rulesTable } from './tables';

const maximumRoles = 50;
const maximumRules = 500;
const stored = fromDrizzle(rolesTable);
const storedRules = fromDrizzle(rulesTable);
/** The most that one look at a table can give. */
const pageSize = 1000;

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

/** Every rule of these projects. One that is left out would allow something. */
async function findRules(
  rules: TableReader<typeof storedRules>,
  projectIds: readonly string[],
) {
  const found: Awaited<ReturnType<typeof rules.find>> = [];
  let page: typeof found;

  do {
    const last = found.at(-1);
    page = await rules.find({
      where: { projectId: { anyOf: projectIds } },
      limit: pageSize,
      ...(last && { after: { id: last.id } }),
    });
    found.push(...page);
  } while (page.length === pageSize);

  return found;
}

function projectOf({ scope }: ExecutionContext) {
  if (!scope.applicationId) {
    throw new Error('A rule is about something in a project.');
  }

  return scope.applicationId;
}

const permissionsServer = defineServer(permissions, {
  tables: { roles: stored, rules: storedRules },
  queries: {
    roles: async ({ tables }) => [
      ...defaultRoles,
      ...(await findRoles(tables.roles)),
    ],
    rules: async (context) =>
      (await findRules(context.tables.rules, [projectOf(context)])).map(
        ({ role, action, target, parts }) => ({ role, action, target, parts }),
      ),
    access: async ({ tables }, { grants }) => {
      const own = new Set(
        grants
          .map(({ role }) => role)
          .filter((id) => !defaultRoles.some((role) => role.id === id)),
      );
      const [roles, rules] = await Promise.all([
        // Most people only have a default one, which needs no look at the table.
        own.size ? findRoles(tables.roles, [...own]) : [],
        findRules(
          tables.rules,
          grants.map(({ projectId }) => projectId),
        ),
      ]);

      return grants.flatMap(({ projectId, role: id }) => {
        const role = [...defaultRoles, ...roles].find(
          (candidate) => candidate.id === id,
        );

        // Without its role, as after it was deleted, nothing is allowed.
        return role
          ? [
              accessWith(
                role,
                projectId,
                rules.filter((rule) => rule.projectId === projectId),
              ),
            ]
          : [];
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
      await commit((tables) => [
        tables.roles.delete({ id }),
        tables.rules.delete({ role: id }),
      ]);
    },
    saveRule: async ({ commit, ...context }, rule) => {
      const projectId = projectOf(context);
      const { role } = rule;

      if (
        role !== null &&
        !defaultRoles.some(({ id }) => id === role) &&
        (await findRoles(context.tables.roles, [role])).length === 0
      ) {
        throw new permissions.errors.saveRule('This role was deleted.');
      }

      const rules = await findRules(context.tables.rules, [projectId]);
      const before = rules.find((other) => isSameRule(other, rule));

      if (!before && rules.length >= maximumRules) {
        throw new permissions.errors.saveRule(
          'This project has too much that is locked or hidden. Undo some of it first.',
        );
      }

      await commit((tables) => [
        before
          ? tables.rules.update({ id: before.id }, { parts: rule.parts })
          : tables.rules.insert({ ...rule, projectId }),
      ]);
    },
    deleteRule: async ({ commit, ...context }, rule) => {
      const rules = await findRules(context.tables.rules, [projectOf(context)]);
      const before = rules.find((other) => isSameRule(other, rule));

      if (before) {
        await commit((tables) => [tables.rules.delete({ id: before.id })]);
      }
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
  tables: { roles: rolesTable, rules: rulesTable },
};
