import { partId } from '@texivora/kernel';
import { z } from 'zod';
import { Projects } from '../../services/projects';
import { define } from './define';

// The service validates the kind and name, so the messages stay its own.
const addInput = z
  .object({
    projectId: z.uuid(),
    kind: z.string(),
    name: z.string().optional(),
  })
  .strict();
const copyInput = addInput.extend({ sourcePartId: partId });
const partInput = z
  .object({
    projectId: z.uuid(),
    partId,
    expectedRevision: z.number().int().positive(),
  })
  .strict();
const renameInput = partInput.extend({ name: z.string() });

export const parts = {
  add: define
    .member('part.add')
    .input(addInput)
    .run(({ projectId, ...input }) =>
      Projects.use((service) => service.addPart(projectId, input)),
    ),
  copy: define
    .member('part.copy')
    .input(copyInput)
    .run(({ projectId, ...input }) =>
      Projects.use((service) => service.copyPart(projectId, input)),
    ),
  archive: define
    .member('part.archive')
    .input(partInput)
    .run(({ projectId, partId, expectedRevision }) =>
      Projects.use((service) =>
        service.archivePart(projectId, partId, expectedRevision),
      ),
    ),
  restore: define
    .member('part.restore')
    .input(partInput)
    .run(({ projectId, partId, expectedRevision }) =>
      Projects.use((service) =>
        service.restorePart(projectId, partId, expectedRevision),
      ),
    ),
  rename: define
    .member('part.rename')
    .input(renameInput)
    .run(({ projectId, partId, expectedRevision, name }) =>
      Projects.use((service) =>
        service.renamePart(projectId, partId, expectedRevision, name),
      ),
    ),
};
