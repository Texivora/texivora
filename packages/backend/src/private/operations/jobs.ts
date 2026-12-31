import { Effect } from 'effect';
import { AgentSaves } from '../../services/agent-saves';
import { AgentTools } from '../../services/agent-tools';
import { Drafts } from '../../services/drafts';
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
      Effect.all(
        [
          Jobs.use((service) => service.list()),
          Drafts.use((service) => service.listWaiting()),
          AgentSaves.use((service) => service.list()),
          AgentTools.use((service) => service.listOwnWaiting()),
        ],
        { concurrency: 'unbounded' },
      ).pipe(
        Effect.map(([samples, drafts, saves, calls]) => [
          ...samples.map((job) => ({ ...job, kind: 'sample' as const })),
          ...drafts.map((draft) => ({ ...draft, kind: 'draft' as const })),
          ...saves.map((save) => ({ ...save, kind: 'saved' as const })),
          ...calls.map((call) => ({ ...call, kind: 'call' as const })),
        ]),
      ),
    ),
};
