/** How long edits pause before they are saved. */
const pause = 2_000;
/** The longest edits that never pause wait to be saved. */
const longestWait = 30_000;
const firstRetry = 5_000;
const longestRetry = 60_000;
const maxAttempts = 5;

/** Why saving failed, and how many times in a row for the same values. */
export type AutosaveFailure = {
  /**
   * A conflict needs the saved page loaded again, invalid values need an
   * edit, and the server may be reached, or agree, on another try.
   */
  kind: 'conflict' | 'invalid' | 'offline' | 'refused';
  attempts: number;
};

/** How long to wait before saving, or undefined to wait for something else. */
export function autosaveDelay(
  failure: AutosaveFailure | null,
  /** Whether nothing was edited since the failure. */
  unchanged: boolean,
  /** How long the oldest unsaved edit has waited. */
  waited: number,
) {
  if (failure?.kind === 'conflict') {
    return undefined;
  }

  if (!failure || !unchanged) {
    return Math.max(0, Math.min(pause, longestWait - waited));
  }

  if (
    failure.kind === 'invalid' ||
    (failure.kind === 'refused' && failure.attempts >= maxAttempts)
  ) {
    return undefined;
  }

  return Math.min(firstRetry * 2 ** (failure.attempts - 1), longestRetry);
}
