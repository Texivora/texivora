import { describe, expect, it } from 'vite-plus/test';
import {
  studioKeys,
  studioList,
  studioScopes,
} from '../src/routes/_studio/-utils/keybindings';

describe('keybindings', () => {
  it('lists bindings that name a shared key with that key', () => {
    expect(studioList).toContainEqual({
      label: 'Save page',
      key: studioKeys.save,
      scope: 'Canvas',
    });
    expect(studioList).toContainEqual({
      label: 'Search and run commands',
      key: 'Mod+K',
      scope: 'Studio',
    });
  });

  it('keeps chords that are given directly', () => {
    expect(
      studioList
        .filter((binding) => binding.label === 'Delete selection')
        .map((binding) => binding.key),
    ).toEqual(['Delete', 'Backspace']);
  });

  it('lists bindings in scope order', () => {
    const order = [...new Set(studioList.map((binding) => binding.scope))];

    expect(order).toEqual(studioScopes);
  });
});
