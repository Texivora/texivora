export type SampleAttempt = {
  index: number;
  attempts: number;
  readyAt: number;
};
export type SampleSchedule = {
  /** Retained when replaying checkpoints written by older Workers; ignored. */
  concurrency?: number;
  successes?: number;
  paused?: boolean;
  stopped?: boolean;
  cooldownUntil: number;
  pending: SampleAttempt[];
};
export type SampleOutcome =
  | { status: 'completed' | 'failed' | 'skipped' | 'paused' | 'stopped' }
  | { status: 'limited'; retryAfterMs: number };

// D1 permits 1,000 queries per paid invocation. Reserve 200 for setup and
// cleanup, and 40 per item attempt (authorization, item ledger, quota metadata,
// reservation and final write/failure). Retries and quota denials count too.
// This bounds database work per durable step, not provider concurrency.
const maximumStepAttempts = Math.floor((1000 - 200) / 40);

/** Plain async work inside one durable step; the caller checkpoints between runs. */
export async function runSampleSchedule(
  state: SampleSchedule,
  execute: (index: number) => Promise<SampleOutcome>,
  fail: (index: number) => Promise<void>,
  clock = {
    now: () => Date.now(),
    wait: (ms: number, signal?: AbortSignal) =>
      new Promise<void>((resolve) => {
        const finish = () => {
          clearTimeout(timer);
          signal?.removeEventListener('abort', finish);
          resolve();
        };

        const timer = setTimeout(finish, ms);
        signal?.addEventListener('abort', finish, { once: true });

        if (signal?.aborted) {
          finish();
        }
      }),
  },
  budgetMs = 300000,
) {
  const next: SampleSchedule = {
    ...state,
    pending: state.pending.map((item) => ({ ...item })),
  };
  const deadline = clock.now() + budgetMs;
  let attempts = 0;
  const running = new Map<number, Promise<void>>();

  function launch(item: SampleAttempt) {
    attempts++;
    const task = (async () => {
      const outcome = await execute(item.index);

      if (outcome.status === 'paused' || outcome.status === 'stopped') {
        next[outcome.status] = true;
        next.pending.push(item);
      } else if (outcome.status === 'failed' || outcome.status === 'limited') {
        const delay =
          outcome.status === 'limited'
            ? outcome.retryAfterMs
            : 30000 * 2 ** item.attempts;

        if (outcome.status === 'limited') {
          next.cooldownUntil = Math.max(
            next.cooldownUntil,
            clock.now() + delay,
          );
        }

        if (outcome.status === 'limited' || item.attempts < 2) {
          next.pending.push({
            ...item,
            attempts: item.attempts + (outcome.status === 'limited' ? 0 : 1),
            readyAt: clock.now() + delay,
          });
        } else {
          await fail(item.index);
        }
      }
    })().finally(() => running.delete(item.index));
    running.set(item.index, task);
  }

  while (next.pending.length || running.size) {
    while (
      attempts < maximumStepAttempts &&
      !next.paused &&
      !next.stopped &&
      clock.now() < deadline &&
      clock.now() >= next.cooldownUntil &&
      next.pending.length > 0
    ) {
      const ready = next.pending.findIndex(
        (item) => item.readyAt <= clock.now(),
      );

      if (ready < 0) {
        break;
      }

      launch(next.pending.splice(ready, 1)[0]!);
    }

    if (running.size) {
      const readyAt =
        next.pending.length &&
        attempts < maximumStepAttempts &&
        !next.paused &&
        !next.stopped
          ? Math.max(
              next.cooldownUntil,
              Math.min(...next.pending.map((item) => item.readyAt)),
            )
          : deadline;
      const wake = new AbortController();

      try {
        await Promise.race([
          ...running.values(),
          ...(readyAt < deadline && clock.now() < deadline
            ? [clock.wait(Math.max(1, readyAt - clock.now()), wake.signal)]
            : []),
        ]);
      } finally {
        wake.abort();
      }
    } else if (
      attempts >= maximumStepAttempts ||
      next.paused ||
      next.stopped ||
      !next.pending.length ||
      clock.now() >= deadline
    ) {
      break;
    } else {
      const readyAt = Math.max(
        next.cooldownUntil,
        Math.min(...next.pending.map((item) => item.readyAt)),
      );

      if (readyAt >= deadline) {
        break;
      }

      await clock.wait(
        Math.min(deadline - clock.now(), Math.max(1, readyAt - clock.now())),
      );
    }
  }

  return next;
}
