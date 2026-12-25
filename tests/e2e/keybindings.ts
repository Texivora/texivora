import type { Page } from '@playwright/test';
import {
  studioKeys,
  studioList,
} from '../../apps/studio/src/routes/_studio/-utils/keybindings';

export { studioKeys };

/**
 * Presses one of Studio's keybindings, taken from the list Studio registers
 * with TanStack Hotkeys. TanStack's `Mod` is Command on a Mac and Control
 * elsewhere, which Playwright calls `ControlOrMeta`.
 */
export async function pressKeybinding(
  page: Page,
  key: (typeof studioList)[number]['key'],
) {
  if (!studioList.some((binding) => binding.key === key)) {
    throw new Error(`Studio has no keybinding for ${key}.`);
  }

  await page.keyboard.press(
    key
      .split('+')
      .map((part) => (part === 'Mod' ? 'ControlOrMeta' : part))
      .join('+'),
  );
}
