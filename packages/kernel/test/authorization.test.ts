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
      'workspace.manageProject',
      'workspace.shareProject',
      'workspace.setSiteAddress',
    ];

    expect(allowed('designer')).toEqual(
      projectAction.options.filter((action) => !owners.includes(action)),
    );
  });

  it('lets an editor only edit items, and a viewer only look', () => {
    expect(allowed('editor')).toEqual([
      'workspace.viewProject',
      'editor.editItems',
    ]);
    expect(allowed('viewer')).toEqual(['workspace.viewProject']);
  });

  it('denies access without a persisted grant', () => {
    expect(() =>
      authorizeApplication(
        { isWorkspaceOwner: false, applicationRole: null },
        'workspace.viewProject',
      ),
    ).toThrow(AccessDeniedError);
  });

  it('lists the roles that can do an action, or all of several', () => {
    expect(rolesWith('editor.editItems')).toEqual(['designer', 'editor']);
    expect(rolesWith(draftActions)).toEqual(['designer']);
    expect(rolesWith('workspace.manageProject')).toEqual([]);
  });
});
