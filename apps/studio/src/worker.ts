import {
  WorkflowEntrypoint,
  type WorkflowEvent,
  type WorkflowStep,
} from 'cloudflare:workers';
import handler from '@tanstack/react-start/server-entry';

type Params = { jobId: string; count: number };

export class SampleGenerationWorkflow extends WorkflowEntrypoint<Env, Params> {
  async run(event: WorkflowEvent<Params>, step: WorkflowStep) {
    try {
      for (let offset = 0; offset < event.payload.count; offset += 5) {
        await step.do(
          `add-batch-${offset}`,
          {
            retries: { limit: 2, delay: '10 seconds', backoff: 'exponential' },
            timeout: '2 minutes',
          },
          async () => {
            const { runSampleJobBatch } = await import(
              '@texivora/backend/private'
            );

            try {
              await runSampleJobBatch(this.env, event.payload.jobId, offset);
            } catch {
              // Workflow retries must not serialize database or provider causes.
              throw new Error('Sample batch could not be completed.');
            }

            return { offset };
          },
        );
      }
    } catch {
      await step.do('record-failure', async () => {
        const { failSampleJob } = await import('@texivora/backend/private');
        await failSampleJob(this.env, event.payload.jobId);
      });
    }
  }
}

export default {
  fetch: handler.fetch,
  scheduled(
    _event: ScheduledController,
    environment: Env,
    context: ExecutionContext,
  ) {
    context.waitUntil(
      import('@texivora/backend/private').then(({ dispatchSampleJobs }) =>
        dispatchSampleJobs(environment),
      ),
    );
  },
};
