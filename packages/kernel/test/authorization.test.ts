import { expect, it } from 'vite-plus/test';
import { allowsActions, draftActions, pageReaders } from '../src/index';

it('needs one action, all of several, or any of them', () => {
  const granted = ['editor.editPages', 'editor.editItems'];

  expect(allowsActions(granted, 'editor.editPages')).toBe(true);
  expect(allowsActions(granted, 'theme.edit')).toBe(false);
  expect(allowsActions(granted, draftActions)).toBe(false);
  expect(allowsActions([...draftActions], draftActions)).toBe(true);
  expect(allowsActions(granted, pageReaders)).toBe(true);
  expect(allowsActions(['theme.edit'], pageReaders)).toBe(false);
});
