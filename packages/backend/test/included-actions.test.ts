import { projectAction } from '@texivora/kernel';
import { expect, it } from 'vite-plus/test';
import { includedActions } from '../src/services/included-actions';

const names = includedActions.map(({ name }) => name);

it('lists everything that a role can do, from the plugins that offer it', () => {
  expect(names).toEqual(expect.arrayContaining(projectAction.options));
  expect(new Set(names).size).toBe(names.length);
});

it('lists what a plugin keeps to itself, by the name that the checkpoint asks', () => {
  expect(includedActions).toContainEqual({
    name: 'notes.create',
    label: 'Write notes',
    plugin: 'Notes',
    isInternal: false,
  });
});
