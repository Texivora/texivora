import type { ReadonlyStore } from '@tanstack/react-store';
import { RevisionConflictError } from '@texivora/kernel';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { type AutosaveFailure, autosaveDelay } from '../../-utils/autosave';
import { StaleComponentError } from '../../-utils/components';

/** The values cannot be saved as they are, such as a page with no name. */
export class InvalidEditError extends Error {}

type Failure = AutosaveFailure & {
  message: string;
  /** The values that failed to save. */
  values: unknown;
};

const conflictMessage = new RevisionConflictError(undefined).message;

// Server functions pass on an error's message only, so that tells them apart.
function failureKind(cause: unknown): Failure['kind'] {
  if (cause instanceof InvalidEditError) {
    return 'invalid';
  }

  if (cause instanceof StaleComponentError) {
    return 'conflict';
  }

  if (cause instanceof TypeError) {
    return 'offline';
  }

  if (cause instanceof Error && cause.message === conflictMessage) {
    return 'conflict';
  }

  return 'refused';
}

// What saves the open editor's edits: its page, and the components edited
// through copies on it.
const openFlushes = new Set<() => Promise<unknown>>();

// Whether the open editor's unsaved edits are being thrown away.
let discarding = false;

/** Leaves the open editor without saving the edits someone chose to discard. */
export async function discardAutosave(leave: () => Promise<void>) {
  discarding = true;

  try {
    await leave();
  } finally {
    discarding = false;
  }
}

/** Saves what the open editor has not autosaved yet, if autosave is on. */
export async function flushAutosave() {
  for (const flush of openFlushes) {
    await flush();
  }
}

/** Has `flush` run whenever open edits are saved at once, until undone. */
export function onFlushAutosave(flush: () => Promise<unknown>) {
  openFlushes.add(flush);

  return () => {
    openFlushes.delete(flush);
  };
}

/**
 * Saves edits shortly after they pause, one save at a time. Edits made while
 * a save runs stay unsaved and go with the next one.
 */
export function useAutosave<Values>({
  enabled,
  changed,
  values,
  isChanged,
  save,
}: {
  enabled: boolean;
  /** Whether anything is unsaved, as last rendered. */
  changed: boolean;
  /** What is edited, followed here so an edit alone renders nothing. */
  values: ReadonlyStore<Values>;
  /** Whether values hold anything that is not saved. */
  isChanged: (values: Values) => boolean;
  save: (values: Values) => Promise<void>;
}) {
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const running = useRef<Promise<boolean>>(undefined);
  const waitingSince = useRef<number>(undefined);

  async function attempt() {
    const submitted = values.get();
    waitingSince.current = undefined;
    setSaving(true);

    try {
      await save(submitted);
      setFailure(null);

      return true;
    } catch (cause) {
      setFailure((previous) => ({
        message:
          cause instanceof Error ? cause.message : 'Unable to save. Try again.',
        kind: failureKind(cause),
        values: submitted,
        attempts: previous?.values === submitted ? previous.attempts + 1 : 1,
      }));

      return false;
    } finally {
      setSaving(false);
    }
  }

  function saveOnce() {
    running.current ??= attempt().finally(() => {
      running.current = undefined;
    });

    return running.current;
  }

  /** Saves everything now. Resolves to whether nothing is left unsaved. */
  async function flush() {
    if (!enabled || discarding) {
      return false;
    }

    // What a running save writes decides whether anything is left: an edit
    // undone meanwhile has to be saved over it.
    await running.current;

    while (isChanged(values.get())) {
      if (!(await saveOnce())) {
        return false;
      }
    }

    return true;
  }

  const saveNow = useEffectEvent(() => {
    if (!discarding) {
      void saveOnce();
    }
  });
  const flushNow = useEffectEvent(() => flush());

  useEffect(() => {
    if (!enabled || !changed || saving) {
      return;
    }

    let timer: ReturnType<typeof setTimeout> | undefined;

    /** Starts waiting for edits to pause, over again with each edit. */
    function wait() {
      clearTimeout(timer);
      const now = Date.now();
      waitingSince.current ??= now;
      const delay = autosaveDelay(
        failure,
        failure?.values === values.get(),
        now - waitingSince.current,
      );

      if (delay !== undefined) {
        timer = setTimeout(() => saveNow(), delay);
      }
    }

    wait();
    const { unsubscribe } = values.subscribe(wait);

    return () => {
      unsubscribe();
      clearTimeout(timer);
    };
  }, [enabled, changed, saving, failure, values]);

  useEffect(() => {
    const run = () => flushNow();

    function saveHidden() {
      if (document.visibilityState === 'hidden') {
        void run();
      }
    }

    const forget = onFlushAutosave(run);
    document.addEventListener('visibilitychange', saveHidden);
    window.addEventListener('online', run);

    return () => {
      forget();
      document.removeEventListener('visibilitychange', saveHidden);
      window.removeEventListener('online', run);
    };
  }, []);

  return {
    saving,
    failure,
    flush,
    /** Forgets a failure, once the saved page is loaded again. */
    reset: () => setFailure(null),
  };
}
