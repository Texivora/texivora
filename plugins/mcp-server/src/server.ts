import { toolNameOf } from '@texivora/core-plugin';
import { defineServer, type TableReader } from '@texivora/plugin-sdk';
import { fromDrizzle } from '@texivora/plugin-sdk-drizzle/sqlite';
import { mcpServer } from './index';
import { projectTools } from './tables';

const tables = { tools: fromDrizzle(projectTools) };

const maximumTools = 50;
const gone = 'This tool is not there any more.';

/** Oldest first, so that a new one changes nothing about the others. */
async function findAll(table: TableReader<typeof tables.tools>) {
  const found = await table.find({ orderBy: 'createdAt', limit: maximumTools });

  return found.map(({ id, title, description, steps, waits, isOn }) => ({
    id,
    title,
    description,
    steps,
    waits,
    isOn,
  }));
}

const mcpServerServer = defineServer(mcpServer, {
  tables,
  queries: {
    list: ({ tables }) => findAll(tables.tools),
    offered: async ({ tables }) =>
      (await findAll(tables.tools))
        .filter(({ isOn }) => isOn)
        .map(({ isOn: _, ...tool }) => tool),
  },
  actions: {
    save: async ({ tables, commit }, { id, ...tool }) => {
      const own = await findAll(tables.tools);

      const name = toolNameOf(tool.title);
      const same = own.find(
        (other) =>
          other.id !== id &&
          (other.title === tool.title ||
            (name !== '' && toolNameOf(other.title) === name)),
      );

      if (same) {
        throw new mcpServer.errors.save(
          `Agents can’t tell this name from “${same.title}”. Choose another one.`,
        );
      }

      if (id) {
        const [[saved]] = await commit((tables) => [
          tables.tools.update({ id }, tool),
        ]);

        if (!saved) {
          throw new mcpServer.errors.save(gone);
        }

        return;
      }

      if (own.length >= maximumTools) {
        throw new mcpServer.errors.save(
          `A project can have up to ${maximumTools} tools. Remove one first.`,
        );
      }

      await commit((tables) => [
        tables.tools.insert({ ...tool, isOn: true, createdAt: Date.now() }),
      ]);
    },
    setOn: async ({ commit }, { id, isOn }) => {
      const [[saved]] = await commit((tables) => [
        tables.tools.update({ id }, { isOn }),
      ]);

      if (!saved) {
        throw new mcpServer.errors.setOn(gone);
      }
    },
    remove: async ({ commit }, { id }) => {
      await commit((tables) => [tables.tools.delete({ id })]);
    },
  },
});

/** What the backend runs. */
export const server = {
  id: 'mcp-server',
  name: 'mcp-server',
  isBuiltIn: true,
  plugin: mcpServer,
  server: mcpServerServer,
  tables: { tools: projectTools },
};
