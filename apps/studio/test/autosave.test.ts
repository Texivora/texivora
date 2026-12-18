import { describe, expect, it } from 'vite-plus/test';
import { autosaveDelay } from '../src/routes/_studio/projects/-utils/autosave';

describe('autosave timing', () => {
  it('waits for a pause, but not for longer than thirty seconds', () => {
    expect(autosaveDelay(null, false, 0)).toBe(2_000);
    expect(autosaveDelay(null, false, 29_000)).toBe(1_000);
    expect(autosaveDelay(null, false, 40_000)).toBe(0);
  });

  it('tries again less and less often, and keeps trying while offline', () => {
    expect(autosaveDelay({ kind: 'offline', attempts: 1 }, true, 0)).toBe(
      5_000,
    );
    expect(autosaveDelay({ kind: 'offline', attempts: 3 }, true, 0)).toBe(
      20_000,
    );
    expect(autosaveDelay({ kind: 'offline', attempts: 20 }, true, 0)).toBe(
      60_000,
    );
    expect(autosaveDelay({ kind: 'refused', attempts: 5 }, true, 0)).toBe(
      undefined,
    );
  });

  it('waits for an edit after invalid values', () => {
    const invalid = { kind: 'invalid', attempts: 1 } as const;

    expect(autosaveDelay(invalid, true, 0)).toBe(undefined);
    expect(autosaveDelay(invalid, false, 0)).toBe(2_000);
  });

  it('never saves over a conflict, even after more edits', () => {
    expect(autosaveDelay({ kind: 'conflict', attempts: 1 }, false, 0)).toBe(
      undefined,
    );
  });
});
