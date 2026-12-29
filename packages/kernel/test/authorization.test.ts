import { describe, expect, it } from 'vite-plus/test';
import {
  AccessDeniedError,
  authorizeApplication,
  draftActions,
  type ProjectAction,
  type ProjectRole,
  projectAction,
  rolesWith,
} from '../src/index';

function allowed(role: ProjectRole) {
  return projectAction.options.filter((action) => {
    try {
      authorizeApplication(
        { isWorkspaceOwner: false, applicationRole: role },
        action,
      );

      return true;
    } catch {
      return false;
    }
  });
}

describe('project roles', () => {
  it('allows owners everything', () => {
    expect(() =>
      authorizeApplication(
        { isWorkspaceOwner: true, applicationRole: null },
        projectAction.options,
      ),
    ).not.toThrow();
  });

  it('lets a designer do all but what belongs to the owner', () => {
    const owners: ProjectAction[] = [
      'project.manage',
      'project.share',
      'site.address',
    ];

    expect(allowed('designer')).toEqual(
      projectAction.options.filter((action) => !owners.includes(action)),
    );
  });

  it('lets an editor only edit items, and a viewer only look', () => {
    expect(allowed('editor')).toEqual(['project.view', 'items.edit']);
    expect(allowed('viewer')).toEqual(['project.view']);
  });

  it('denies access without a persisted grant', () => {
    expect(() =>
      authorizeApplication(
        { isWorkspaceOwner: false, applicationRole: null },
        'project.view',
      ),
    ).toThrow(AccessDeniedError);
  });

  it('lists the roles that can do an action, or all of several', () => {
    expect(rolesWith('items.edit')).toEqual(['designer', 'editor']);
    expect(rolesWith(draftActions)).toEqual(['designer']);
    expect(rolesWith('project.manage')).toEqual([]);
  });
});
