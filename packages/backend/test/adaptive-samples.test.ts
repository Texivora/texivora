import { describe, expect, it, vi } from 'vite-plus/test';
import {
  runSampleSchedule,
  type SampleOutcome,
} from '../src/services/adaptive-samples';

function schedule(count: number) {
  return {
    cooldownUntil: 0,
    pending: Array.from({ length: count }, (_, index) => ({
      index,
      attempts: 0,
      readyAt: 0,
    })),
  };
}

function clock() {
  let time = 0;

  return {
    now: () => time,
    wait: async (ms: number) => {
      time += ms;
    },
  };
}

describe('provider-admitted sample scheduling', () => {
  it('admits a parallel step and checkpoints excess work before its database budget is exhausted', async () => {
    const pending: Array<(result: SampleOutcome) => void> = [];
    const run = runSampleSchedule(
      schedule(30),
      () => new Promise((resolve) => pending.push(resolve)),
      vi.fn(),
    );
    await vi.waitFor(() => expect(pending).toHaveLength(20));
    pending.forEach((resolve) => resolve({ status: 'completed' }));
    const state = await run;
    expect(state.pending).toHaveLength(10);
    expect(
      (
        await runSampleSchedule(
          state,
          async () => ({ status: 'completed' }),
          vi.fn(),
        )
      ).pending,
    ).toEqual([]);
  });
  it('counts retries against the same step budget and resumes without duplicating success', async () => {
    const execute = vi.fn(async () => ({ status: 'failed' as const }));
    const fail = vi.fn();
    const state = await runSampleSchedule(schedule(10), execute, fail, clock());
    expect(execute).toHaveBeenCalledTimes(20);
    expect(fail).not.toHaveBeenCalled();
    expect(state.pending).toHaveLength(10);
    expect(state.pending.every((item) => item.attempts === 2)).toBe(true);
    const next = await runSampleSchedule(state, execute, fail, clock());
    expect(next.pending).toEqual([]);
    expect(fail).toHaveBeenCalledTimes(10);
  });
  it('rechecks shared admission after a wait without waiting for another model response', async () => {
    let finishSlow: (() => void) | undefined;
    let attempts = 0;
    const run = runSampleSchedule(
      schedule(2),
      async (index) => {
        if (index === 0) {
          await new Promise<void>((resolve) => {
            finishSlow = resolve;
          });
        } else if (++attempts === 1) {
          return { status: 'limited', retryAfterMs: 10 };
        }

        return { status: 'completed' };
      },
      vi.fn(),
    );
    await vi.waitFor(() => expect(attempts).toBe(2));
    finishSlow!();
    expect((await run).pending).toEqual([]);
  });
  it('does not spend retry attempts on a provider quota wait and checkpoints long waits', async () => {
    const timer = clock();
    const fail = vi.fn();
    const state = await runSampleSchedule(
      schedule(3),
      async () => ({ status: 'limited', retryAfterMs: 86400000 }),
      fail,
      timer,
      1000,
    );
    expect(state.pending).toHaveLength(3);
    expect(state.pending.every((item) => item.attempts === 0)).toBe(true);
    expect(fail).not.toHaveBeenCalled();
    expect(timer.now()).toBe(0);
  });
  it('isolates actual failures and refills completed work without duplicating successes', async () => {
    const calls: number[] = [];
    const fail = vi.fn();
    const result = await runSampleSchedule(
      schedule(3),
      async (index) => {
        calls.push(index);

        return index === 1 ? { status: 'failed' } : { status: 'completed' };
      },
      fail,
      clock(),
    );
    expect(calls.filter((index) => index === 0)).toHaveLength(1);
    expect(calls.filter((index) => index === 1)).toHaveLength(3);
    expect(fail).toHaveBeenCalledExactlyOnceWith(1);
    expect(result.pending).toEqual([]);
  });
});
