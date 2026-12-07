import {
  listInput,
  note,
  noteDraft,
  notePage,
  updateInput,
} from '@texivora/notes-plugin';
import { Effect } from 'effect';
import { z } from 'zod';
import { parseInput } from '../../services/input';
import { Notes } from '../../services/notes';
import { define } from './define';

const scopeInput = z
  .object({ applicationId: z.uuid(), installationId: z.uuid() })
  .strict();
const installInput = z.object({ applicationId: z.uuid() }).strict();
const listNotesInput = scopeInput.extend({ value: listInput });
const createNoteInput = scopeInput.extend({ value: noteDraft });
const updateNoteInput = scopeInput.extend({ value: updateInput });

export const notes = {
  install: define
    .member('plugin.install')
    .input(installInput)
    .run(({ applicationId }) =>
      Notes.use((service) => service.installNotes(applicationId)),
    ),
  list: define
    .member('notes.list')
    .input(listNotesInput)
    .run(({ applicationId, installationId, value }) =>
      Notes.use((service) =>
        service.executeNotes(applicationId, installationId, {
          kind: 'query',
          name: 'list',
          input: value,
        }),
      ).pipe(Effect.flatMap((result) => parseInput(notePage, result))),
    ),
  create: define
    .member('notes.create')
    .input(createNoteInput)
    .run(({ applicationId, installationId, value }) =>
      Notes.use((service) =>
        service.executeNotes(applicationId, installationId, {
          kind: 'action',
          name: 'create',
          input: value,
        }),
      ).pipe(Effect.flatMap((result) => parseInput(note, result))),
    ),
  update: define
    .member('notes.update')
    .input(updateNoteInput)
    .run(({ applicationId, installationId, value }) =>
      Notes.use((service) =>
        service.executeNotes(applicationId, installationId, {
          kind: 'action',
          name: 'update',
          input: value,
        }),
      ).pipe(Effect.flatMap((result) => parseInput(note, result))),
    ),
};
