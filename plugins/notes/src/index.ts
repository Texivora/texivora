import { action, definePlugin, query } from '@texivora/plugin-sdk';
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
  queries: {
    list: query({ label: 'See notes', input: listInput, output: notePage }),
  },
  actions: {
    create: action({ label: 'Write notes', input: noteDraft, output: note }),
    update: action({ label: 'Change notes', input: updateInput, output: note }),
  },
});
