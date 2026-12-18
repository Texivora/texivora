import { describe, expect, it } from 'vite-plus/test';
import {
  AccessDeniedError,
  type ApplicationPermission,
  authorizeApplication,
  type ProjectRole,
  rolesWith,
} from '../src/index';

const permissions: ApplicationPermission[] = [
  'read',
  'content',
  'design',
  'share',
  'manage',
];

function allowed(role: ProjectRole) {
  return permissions.filter((permission) => {
    try {
      authorizeApplication(
        { isWorkspaceOwner: false, applicationRole: role },
        permission,
      );

      return true;
    } catch {
      return false;
    }
  });
}

describe('project roles', () => {
  it('allows owners everything', () => {
    for (const permission of permissions) {
      expect(() =>
        authorizeApplication(
          { isWorkspaceOwner: true, applicationRole: null },
          permission,
        ),
      ).not.toThrow();
    }
  });

  it('lets a designer edit content and design, but not share or manage', () => {
    expect(allowed('designer')).toEqual(['read', 'content', 'design']);
  });

  it('lets an editor edit content only', () => {
    expect(allowed('editor')).toEqual(['read', 'content']);
  });

  it('limits a viewer to reading', () => {
    expect(allowed('viewer')).toEqual(['read']);
  });

  it('denies access without a persisted grant', () => {
    expect(() =>
      authorizeApplication(
        { isWorkspaceOwner: false, applicationRole: null },
        'read',
      ),
    ).toThrow(AccessDeniedError);
  });

  it('lists the roles that give a permission', () => {
    expect(rolesWith('read')).toEqual(['designer', 'editor', 'viewer']);
    expect(rolesWith('content')).toEqual(['designer', 'editor']);
    expect(rolesWith('design')).toEqual(['designer']);
    expect(rolesWith('share')).toEqual([]);
    expect(rolesWith('manage')).toEqual([]);
  });
});
