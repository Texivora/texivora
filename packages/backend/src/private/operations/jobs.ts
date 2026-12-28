import { Effect } from 'effect';
import {
  Jobs,
  sampleJobControlInput,
  sampleJobInput,
} from '../../services/jobs';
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
  list: define
    .member('notifications.list')
    .run(() =>
      Jobs.use((service) => service.list()).pipe(
        Effect.map((samples) =>
          samples.map((job) => ({ ...job, kind: 'sample' as const })),
        ),
      ),
    ),
};
