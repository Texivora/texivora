import type { Database } from '@texivora/database';
import { backgroundJobs } from '@texivora/database/schema';
import { and, eq } from 'drizzle-orm';
import type { SampleWorkflow } from './jobs';

export class SampleJobControl extends Error {
  constructor(readonly command: 'paused' | 'stopped') {
    super('Sample job is not accepting new work.');
  }
}

/** Reconcile durable intent; the scheduled dispatcher retries failed delivery. */
export async function syncSampleControl(
  db: Database,
  workflow: SampleWorkflow | undefined,
  id: string,
  command: 'active' | 'paused' | 'stopped',
) {
  if (command !== 'paused') {
    if (!workflow) {
      return;
    }

    const instance = await workflow.get(id);
    const status = await instance.status();

    if (!['complete', 'errored', 'terminated'].includes(status.status)) {
      if (command === 'stopped') {
        await instance.terminate();
      } else {
        await instance.sendEvent({ type: 'sample-control', payload: {} });
      }
    }
  }

  await db
    .update(backgroundJobs)
    .set({ controlSynced: true })
    .where(and(eq(backgroundJobs.id, id), eq(backgroundJobs.command, command)));
}
