import { z } from 'zod';
import { Icons } from '../../services/icons';
import { define } from './define';

const projectInput = z.object({ projectId: z.uuid() }).strict();
const fileInput = projectInput.extend({
  pack: z.uuid(),
  digest: z.string().regex(/^sha256:[\da-f]{64}$/),
  file: z.number().int().min(0).max(1000),
});

export const icons = {
  list: define
    .member('project_icons.list')
    .input(projectInput)
    .run(({ projectId }) =>
      Icons.use((service) => service.listIcons(projectId)),
    ),
  read: define
    .member('project_icons.read')
    .input(fileInput)
    .run(({ projectId, ...file }) =>
      Icons.use((service) => service.readIcons(projectId, file)),
    ),
};
