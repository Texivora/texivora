import { z } from 'zod';
import { Activity } from '../../services/activity';
import { ActivityEntries } from '../../services/activity-entries';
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

const entryInput = z.strictObject({
  projectId: z.uuid(),
  key: z.string().min(1).max(200),
  /** The first revision of a few in a row that show as one entry. */
  from: z.int().positive().optional(),
});
const drawInput = entryInput.extend({ version: z.enum(['before', 'after']) });

export const activity = {
  list: define
    .member('project_activity.list')
    .input(listInput)
    .run(({ projectId, before }) =>
      Activity.use((service) => service.list(projectId, before)),
    ),
  open: define
    .member('project_activity.open')
    .input(entryInput)
    .run(({ projectId, key, from }) =>
      ActivityEntries.use((service) => service.open(projectId, key, from)),
    ),
  draw: define
    .member('project_activity.draw')
    .input(drawInput)
    .run(({ projectId, key, version, from }) =>
      ActivityEntries.use((service) =>
        service.draw(projectId, key, version, from),
      ),
    ),
};
