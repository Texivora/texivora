import {
  WorkflowEntrypoint,
  type WorkflowEvent,
  type WorkflowStep,
} from 'cloudflare:workers';
import handler from '@tanstack/react-start/server-entry';

type SampleSchedule = Awaited<
  ReturnType<typeof import('@texivora/backend/private')['runAdaptiveSampleJob']>
>;
type PackCopy = Parameters<
  typeof import('@texivora/backend/private')['copyOpenPack']
>[1];
type Params = { jobId: string; count: number };

export class SampleGenerationWorkflow extends WorkflowEntrypoint<Env, Params> {
  async run(event: WorkflowEvent<Params>, step: WorkflowStep) {
    let state: SampleSchedule = {
      cooldownUntil: 0,
      pending: Array.from({ length: event.payload.count }, (_, index) => ({
        index,
        attempts: 0,
        readyAt: 0,
      })),
    };

    for (let checkpoint = 0; state.pending.length; checkpoint++) {
      if (state.stopped) {
        return;
      }

      if (state.paused) {
        try {
          await step.waitForEvent(`job-control-${checkpoint}`, {
            type: 'sample-control',
            timeout: '24 hours',
          });
        } catch {
          // Recheck durable intent after the event wait expires.
        }
      }

      if (!state.paused && state.cooldownUntil > Date.now()) {
        await step.sleep(
          `provider-reset-${checkpoint}`,
          Math.max(1, state.cooldownUntil - Date.now()),
        );
      }

      state = await step.do(
        `schedule-items-${checkpoint}`,
        {
          retries: { limit: 2, delay: '30 seconds', backoff: 'exponential' },
          timeout: '10 minutes',
        },
        async () => {
          const { runAdaptiveSampleJob } = await import(
            '@texivora/backend/private'
          );

          try {
            return await runAdaptiveSampleJob(
              this.env,
              event.payload.jobId,
              state,
            );
          } catch {
            throw new Error('Sample scheduling could not be completed.');
          }
        },
      );
    }

    if (state.stopped) {
      return;
    }

    await step.do('finish-items', async () => {
      const { failSampleJob } = await import('@texivora/backend/private');
      await failSampleJob(this.env, event.payload.jobId);
    });
  }
}

/** Copies an open icon pack to a workspace, for an agent that adds it. */
export class IconPackWorkflow extends WorkflowEntrypoint<Env, PackCopy> {
  async run(event: WorkflowEvent<PackCopy>, step: WorkflowStep) {
    const { copyOpenPack } = await import('@texivora/backend/private');

    await copyOpenPack(this.env, event.payload, (name, work) =>
      step.do(
        name,
        {
          retries: { limit: 2, delay: '2 seconds', backoff: 'exponential' },
          timeout: '1 minute',
        },
        work,
      ),
    );
  }
}

export default {
  fetch: handler.fetch,
  scheduled(
    _event: ScheduledController,
    environment: Env,
    context: ExecutionContext,
  ) {
    const backend = import('@texivora/backend/private');

    context.waitUntil(
      backend.then(({ dispatchSampleJobs }) => dispatchSampleJobs(environment)),
    );
    context.waitUntil(
      backend.then(({ tendSiteDomains }) => tendSiteDomains(environment)),
    );
    context.waitUntil(
      backend.then(({ clearDrafts }) => clearDrafts(environment)),
    );
    context.waitUntil(
      backend.then(({ clearUploads }) => clearUploads(environment)),
    );
    context.waitUntil(
      backend.then(({ clearWaitingCalls }) => clearWaitingCalls(environment)),
    );
  },
};
