import { describe, expect, it } from 'vite-plus/test';
import {
  compareVersions,
  notesSince,
  releaseNotes,
} from '../src/lib/release-notes';

function note(version: string) {
  return { version, changes: [`Changes in ${version}`] };
}

describe('Studio release notes', () => {
  it('orders versions by number rather than text', () => {
    expect(compareVersions('0.10.0', '0.9.3')).toBeGreaterThan(0);
    expect(compareVersions('1.0.0', '1.0.0')).toBe(0);
    expect(compareVersions('0.12.1', '0.12.2')).toBeLessThan(0);
  });

  it('lists the versions newer than the running one, newest first', () => {
    const all = [note('0.12.0'), note('0.13.0'), note('0.12.1')];

    expect(notesSince('0.12.0', all)).toEqual({
      notes: [note('0.13.0'), note('0.12.1')],
      earlier: 0,
    });
    expect(notesSince('0.13.0', all)).toEqual({ notes: [], earlier: 0 });
  });

  it('sums up the versions beyond the first five', () => {
    const all = ['0.1.0', '0.2.0', '0.3.0', '0.4.0', '0.5.0', '0.6.0', '0.7.0'];
    const { notes, earlier } = notesSince('0.0.1', all.map(note));

    expect(notes.map((item) => item.version)).toEqual([
      '0.7.0',
      '0.6.0',
      '0.5.0',
      '0.4.0',
      '0.3.0',
    ]);
    expect(earlier).toBe(2);
  });

  it('rejects notes that are not plain lists of changes', () => {
    expect(releaseNotes.safeParse([note('next')]).success).toBe(false);
    expect(
      releaseNotes.safeParse([{ version: '1.0.0', changes: [] }]).success,
    ).toBe(false);
  });
});
