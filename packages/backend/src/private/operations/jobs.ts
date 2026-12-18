import { Jobs, sampleJobInput } from '../../services/jobs';
import { define } from './define';

export const jobs = {
  start: define
    .member('sample_job.create')
    .input(sampleJobInput)
    .run((input) => Jobs.use((service) => service.enqueue(input))),
  list: define
    .member('notifications.list')
    .run(() => Jobs.use((service) => service.list())),
};
