import { z } from 'zod';
import { History } from '../../services/history';
import { define } from './define';

const listInput = z.strictObject({
  projectId: z.uuid(),
  /** Where the entries before these ended. */
  before: z
    .strictObject({
      at: z.int().nonnegative(),
      key: z.string().min(1).max(200),
    })
    .optional(),
});

export const history = {
  list: define
    .member('project_history.list')
    .input(listInput)
    .run(({ projectId, before }) =>
      History.use((service) => service.list(projectId, before)),
    ),
};
