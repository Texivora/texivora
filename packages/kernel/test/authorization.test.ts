import { describe, expect, it } from 'vite-plus/test';
import { AccessDeniedError, authorizeApplication } from '../src/index';

describe('application grants', () => {
  it('allows owners to manage and share their applications', () => {
    for (const permission of ['read', 'manage', 'share'] as const) {
      expect(() =>
        authorizeApplication(
          { isWorkspaceOwner: true, applicationRole: null },
          permission,
        ),
      ).not.toThrow();
    }
  });

  it('limits an application client to reading', () => {
    expect(() =>
      authorizeApplication(
        { isWorkspaceOwner: false, applicationRole: 'client' },
        'read',
      ),
    ).not.toThrow();
    expect(() =>
      authorizeApplication(
        { isWorkspaceOwner: false, applicationRole: 'client' },
        'manage',
      ),
    ).toThrow(AccessDeniedError);
    expect(() =>
      authorizeApplication(
        { isWorkspaceOwner: false, applicationRole: 'client' },
        'share',
      ),
    ).toThrow(AccessDeniedError);
  });

  it('denies sibling access without a persisted grant', () => {
    expect(() =>
      authorizeApplication(
        { isWorkspaceOwner: false, applicationRole: null },
        'read',
      ),
    ).toThrow(AccessDeniedError);
  });
});
