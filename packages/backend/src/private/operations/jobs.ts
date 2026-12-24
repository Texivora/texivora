import { Effect } from 'effect';
import {
  Jobs,
  sampleJobControlInput,
  sampleJobInput,
} from '../../services/jobs';
import { Plugins } from '../../services/plugins';
import { define } from './define';

export const jobs = {
  control: define
    .member('sample_job.control')
    .input(sampleJobControlInput)
    .run((input) => Jobs.use((service) => service.control(input))),
  start: define
    .member('sample_job.create')
    .input(sampleJobInput)
    .run((input) => Jobs.use((service) => service.enqueue(input))),
  list: define.member('notifications.list').run(() =>
    Effect.gen(function* () {
      const samples = yield* Jobs.use((service) => service.list());
      const installs = yield* Plugins.use((service) => service.listInstalls());

      return [
        ...samples.map((job) => ({ ...job, kind: 'sample' as const })),
        ...installs.map((install) => ({
          ...install,
          kind: 'plugin' as const,
        })),
      ].sort((first, second) => second.createdAt - first.createdAt);
    }),
  ),
};
