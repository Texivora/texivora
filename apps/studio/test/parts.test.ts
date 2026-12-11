import { describe, expect, it } from 'vite-plus/test';
import { selectedWebApp } from '../src/routes/_studio/projects/-utils/parts';

const parts = [
  { id: 'first', kind: 'web', archived: false },
  { id: 'second', kind: 'web', archived: false },
  { id: 'closed', kind: 'web', archived: true },
  { id: 'phone', kind: 'mobile', archived: false },
] as const;

describe('selected Web app', () => {
  it('publishes the open Web app, not the first one', () => {
    expect(selectedWebApp([...parts], 'second')?.id).toBe('second');
  });

  it('falls back to the first open Web app outside a Web app', () => {
    expect(selectedWebApp([...parts], 'phone')?.id).toBe('first');
    expect(selectedWebApp([...parts], 'closed')?.id).toBe('first');
    expect(selectedWebApp([...parts])?.id).toBe('first');
  });

  it('has none when every Web app is archived', () => {
    expect(
      selectedWebApp([{ id: 'closed', kind: 'web', archived: true }]),
    ).toBeUndefined();
  });
});
