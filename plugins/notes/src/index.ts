import {
  definePlugin,
  defineServer,
  type ExecutionContext,
} from '@texivora/plugin-sdk';
import { z } from 'zod';

export const noteDraft = z
  .object({
    title: z.string().trim().min(1).max(200),
    body: z.string().max(100_000),
  })
  .strict();
export const note = noteDraft.extend({
  id: z.string().min(1),
  revision: z.number().int().positive(),
  createdAt: z.number().int().nonnegative(),
});
export const listInput = z
  .object({
    limit: z.number().int().min(1).max(100),
    cursor: z.string().max(1000).optional(),
  })
  .strict();
export const updateInput = noteDraft
  .extend({
    id: z.string().min(1),
    expectedRevision: z.number().int().positive(),
  })
  .strict();
export const notePage = z.object({
  items: z.array(note),
  nextCursor: z.string().optional(),
});

export const notes = definePlugin({
  type: 'feature',
  name: 'Notes',
  author: 'Texivora',
  permissions: {
    read: { description: 'Read notes' },
    write: { description: 'Create and update notes' },
  },
  queries: { list: { permission: 'read', input: listInput, output: notePage } },
  actions: {
    create: { permission: 'write', input: noteDraft, output: note },
    update: { permission: 'write', input: updateInput, output: note },
  },
});

/** Host implementations must enforce scope/revisions and commit writes with authorization and audit atomically. */
export interface NotesStorage {
  list(
    context: ExecutionContext,
    input: z.infer<typeof listInput>,
  ): Promise<z.infer<typeof notePage>>;
  create(
    context: ExecutionContext,
    input: z.infer<typeof noteDraft>,
  ): Promise<z.infer<typeof note>>;
  update(
    context: ExecutionContext,
    input: z.infer<typeof updateInput>,
  ): Promise<z.infer<typeof note>>;
}

export interface NotesOptions {
  /** Trusted synchronous validation only; throwing rejects creation before persistence. */
  beforeCreate?: (input: Readonly<z.infer<typeof noteDraft>>) => void;
}

export function createNotesServer(
  storage: NotesStorage,
  options: NotesOptions = {},
) {
  return defineServer(notes, {
    queries: { list: (context, input) => storage.list(context, input) },
    actions: {
      create: (context, input) => {
        options.beforeCreate?.(Object.freeze({ ...input }));

        return storage.create(context, input);
      },
      update: (context, input) => storage.update(context, input),
    },
  });
}
