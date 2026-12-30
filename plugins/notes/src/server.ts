import { defineServer } from '@texivora/plugin-sdk';
import { fromDrizzle } from '@texivora/plugin-sdk-drizzle/sqlite';
import { note, notes } from './index';
import { notes as notesTable } from './tables';

/** The last note of a page, which the next page comes after. */
const cursorSchema = note.pick({ createdAt: true, id: true });

const notesServer = defineServer(notes, {
  tables: { notes: fromDrizzle(notesTable) },
  queries: {
    list: async ({ tables }, { limit, cursor }) => {
      const found = await tables.notes.find({
        orderBy: 'createdAt',
        // One more, to know whether there is a next page.
        limit: limit + 1,
        ...(cursor && { after: cursorSchema.parse(JSON.parse(cursor)) }),
      });
      const items = found.slice(0, limit);
      const last = items.at(-1);

      return {
        items,
        ...(found.length > limit &&
          last && {
            nextCursor: JSON.stringify({
              createdAt: last.createdAt,
              id: last.id,
            }),
          }),
      };
    },
  },
  actions: {
    create: async ({ commit }, draft) => {
      const [created] = await commit((tables) => [
        tables.notes.insert({ ...draft, createdAt: Date.now() }),
      ]);

      return created;
    },
    update: async ({ commit }, { id, expectedRevision, ...draft }) => {
      // Refused when someone else changed the note in the meantime.
      const [[updated]] = await commit((tables) => [
        tables.notes.update(
          { id, revision: expectedRevision },
          { ...draft, revision: expectedRevision + 1 },
        ),
      ]);

      return updated!;
    },
  },
});

/** What the backend runs, for projects that have Notes. */
export const server = {
  id: '903b99db-b22a-4a11-8d77-c0859f1e853c',
  name: 'notes',
  plugin: notes,
  server: notesServer,
  tables: { notes: notesTable },
};
