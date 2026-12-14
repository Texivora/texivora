import { describe, expect, it } from 'vite-plus/test';
import {
  addableKinds,
  isOpenApp,
  projectSummary,
  selectedApp,
  selectedWebApp,
  showsParts,
} from '../src/routes/_studio/projects/-utils/parts';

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

  it('has none inside an app that is not an open Web app', () => {
    expect(selectedWebApp([...parts], 'phone')).toBeUndefined();
    expect(selectedWebApp([...parts], 'closed')).toBeUndefined();
  });

  it('is the first open Web app outside an app', () => {
    expect(selectedWebApp([...parts])?.id).toBe('first');
  });

  it('has none when every Web app is archived', () => {
    expect(
      selectedWebApp([{ id: 'closed', kind: 'web', archived: true }]),
    ).toBeUndefined();
  });
});

describe('selected app', () => {
  it('is the open app, whatever its kind', () => {
    expect(selectedApp([...parts], 'phone')?.id).toBe('phone');
    expect(selectedApp([...parts], 'closed')).toBeUndefined();
  });

  it('is the first open app outside an app, Web apps first', () => {
    expect(
      selectedApp([
        { id: 'service', kind: 'backend', archived: false },
        { id: 'phone', kind: 'mobile', archived: false },
        { id: 'site', kind: 'web', archived: false },
      ])?.id,
    ).toBe('site');
    expect(
      selectedApp([
        { id: 'site', kind: 'web', archived: true },
        { id: 'phone', kind: 'mobile', archived: false },
      ])?.id,
    ).toBe('phone');
  });

  it('has none in a project of services', () => {
    expect(
      selectedApp([{ id: 'service', kind: 'backend', archived: false }]),
    ).toBeUndefined();
  });
});

describe('open app', () => {
  it('is an open app of any kind, not an archived one or a service', () => {
    expect(isOpenApp([...parts], 'phone')).toBe(true);
    expect(isOpenApp([...parts], 'closed')).toBe(false);
    expect(
      isOpenApp(
        [{ id: 'service', kind: 'backend', archived: false }],
        'service',
      ),
    ).toBe(false);
  });
});

describe('project parts', () => {
  it('lists parts only once more than one is open', () => {
    expect(
      showsParts([
        { id: 'site', kind: 'web', archived: false },
        { id: 'service', kind: 'backend', archived: true },
      ]),
    ).toBe(false);
    expect(
      showsParts([
        { id: 'site', kind: 'web', archived: false },
        { id: 'service', kind: 'backend', archived: false },
      ]),
    ).toBe(true);
  });

  it('offers a Backend only while the project has none', () => {
    expect(addableKinds([...parts])).toEqual([
      'web',
      'mobile',
      'extension',
      'backend',
    ]);
    expect(
      addableKinds([{ id: 'service', kind: 'backend', archived: false }]),
    ).toEqual(['web', 'mobile', 'extension']);
    // An archived Backend is restored instead.
    expect(
      addableKinds([{ id: 'service', kind: 'backend', archived: true }]),
    ).not.toContain('backend');
  });

  it('summarizes open parts apps first', () => {
    expect(
      projectSummary([
        { id: 'service', kind: 'backend', archived: false },
        { id: 'site', kind: 'web', archived: false },
        { id: 'other', kind: 'web', archived: false },
      ]),
    ).toBe('Web app + Backend');
  });
});
