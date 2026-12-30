import { Effect } from 'effect';
import { z } from 'zod';
import { Activity } from '../../services/activity';
import { ActivityEntries } from '../../services/activity-entries';
import { ActivityRecovery } from '../../services/activity-recovery';
import { Sites } from '../../services/sites';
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
const recoverInput = drawInput.extend({
  // More than an entry can have.
  ids: z.array(z.string().min(1).max(200)).min(1).max(1000),
});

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
  recover: define
    .member('project_activity.recover')
    .input(recoverInput)
    .run(({ projectId, ...wanted }) =>
      Effect.gen(function* () {
        const { results, appIds } = yield* ActivityRecovery.use((service) =>
          service.recover(projectId, wanted),
        );
        const isThemed = results.some(
          ({ id, problem }) => id === 'theme' && problem === null,
        );
        // All sites of a project use its theme.
        const themed = isThemed
          ? yield* Sites.use((service) => service.autoPublished(projectId))
          : [];

        return { results, appIds: [...new Set([...appIds, ...themed])] };
      }),
    ),
};
