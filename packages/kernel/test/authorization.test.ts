import { describe, expect, it } from 'vite-plus/test';
import {
  actionsOf,
  allowsActions,
  draftActions,
  type ProjectAction,
  projectAction,
  rolesWith,
} from '../src/index';

describe('project roles', () => {
  it('lets a designer do all but what belongs to the owner', () => {
    const owners: ProjectAction[] = [
      'project.manage',
      'project.share',
      'locks.edit',
      'site.address',
    ];

    expect(actionsOf('owner')).toEqual(projectAction.options);
    expect(actionsOf('designer')).toEqual(
      projectAction.options.filter((action) => !owners.includes(action)),
    );
  });

  it('lets an editor only edit items, and a viewer only look', () => {
    expect(actionsOf('editor')).toEqual(['project.view', 'items.edit']);
    expect(actionsOf('viewer')).toEqual(['project.view']);
  });

  it('needs all of several actions', () => {
    expect(allowsActions(actionsOf('designer'), draftActions)).toBe(true);
    expect(allowsActions(actionsOf('editor'), draftActions)).toBe(false);
    expect(rolesWith('items.edit')).toEqual(['designer', 'editor']);
    expect(rolesWith(draftActions)).toEqual(['designer']);
    expect(rolesWith('project.manage')).toEqual([]);
  });
});
