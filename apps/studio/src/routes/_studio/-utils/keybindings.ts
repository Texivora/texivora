import { type HotkeyChord, validateHotkey } from '@tanstack/react-hotkeys';
import { z } from 'zod';

/** A binding's key: the name of a shared key, or a chord used only here. */
type BindingKey<TKeys> = Extract<keyof TKeys, string> | HotkeyChord;

type Bindings<TKeys, TScope extends string> = Record<
  TScope,
  { label: string; key: BindingKey<TKeys> }[]
>;
type IsKeyNameFn<TKeys extends Record<string, HotkeyChord>> = (
  key: BindingKey<TKeys>,
) => key is Extract<keyof TKeys, string>;
type ResolveKeyFn<TKeys extends Record<string, HotkeyChord>> = (
  key: BindingKey<TKeys>,
) => HotkeyChord;

type CreateKeybindingsOptions<
  TKeys extends Record<string, HotkeyChord>,
  TScope extends string,
> = {
  keys: TKeys;
  /** The scopes, in the order the keybindings settings show them. */
  scopes: z.ZodEnum<{ [Scope in TScope]: Scope }>;
  bindings: Bindings<TKeys, TScope>;
};

export type Keybinding<TScope extends string = string> = {
  label: string;
  key: HotkeyChord;
  scope: TScope;
};

const registeredScopes = z.enum(['Studio', 'Project', 'Canvas']);

export const {
  /**
   * Chords that Studio code listens for, by name.
   */
  keys: studioKeys,
  /**
   * Every keybinding, in scope order, as the keybindings settings list them.
   */
  list: studioList,
  /**
   * The registered scopes, in the order the keybindings settings show them.
   */
  scopes: studioScopes,
} = createKeybindings({
  scopes: registeredScopes,
  keys: {
    search: 'Mod+K',
    find: 'Mod+F',
    settings: 'Mod+,',
    sidebar: 'Mod+B',
    save: 'Mod+S',
    undo: 'Mod+Z',
    redo: 'Mod+Shift+Z',
    selectAll: 'Mod+A',
    share: 'Mod+Shift+S',
    publish: 'Mod+Alt+P',
    queryPanel: 'Mod+J',
    zoomIn: 'Mod+=',
    zoomOut: 'Mod+-',
    inspector: 'Mod+Alt+B',
    pageView: 'Mod+Alt+1',
    overviewView: 'Mod+Alt+2',
    splitView: 'Mod+Alt+3',
    alignLeft: 'Alt+A',
    alignCenter: 'Alt+H',
    alignRight: 'Alt+D',
    alignTop: 'Alt+W',
    alignMiddle: 'Alt+V',
    alignBottom: 'Alt+S',
    distributeHorizontal: 'Alt+Shift+H',
    distributeVertical: 'Alt+Shift+V',
  },
  bindings: {
    Studio: [
      { label: 'Search and run commands', key: 'search' },
      {
        label: 'Open current project or workspace settings',
        key: 'settings',
      },
      { label: 'Toggle navigation sidebar', key: 'sidebar' },
    ],
    Project: [
      { label: 'Search plugins or items', key: 'find' },
      { label: 'Toggle query panel in Data', key: 'queryPanel' },
      { label: 'Share project', key: 'share' },
      { label: 'Open publishing', key: 'publish' },
    ],
    Canvas: [
      { label: 'Save page', key: 'save' },
      { label: 'Undo', key: 'undo' },
      { label: 'Redo', key: 'redo' },
      { label: 'Redo', key: 'Mod+Y' },
      { label: 'Zoom in', key: 'zoomIn' },
      { label: 'Zoom out', key: 'zoomOut' },
      { label: 'Toggle right inspector', key: 'inspector' },
      { label: 'Page view', key: 'pageView' },
      { label: 'Overview', key: 'overviewView' },
      { label: 'Split view', key: 'splitView' },
      { label: 'Select', key: 'V' },
      { label: 'Draw rectangle', key: 'R' },
      { label: 'Draw circle', key: 'O' },
      { label: 'Draw text', key: 'T' },
      { label: 'Return to select tool / cancel drawing', key: 'Escape' },
      { label: 'Toggle preview', key: 'Mod+Enter' },
      { label: 'Select all', key: 'selectAll' },
      { label: 'Duplicate selection', key: 'Mod+D' },
      { label: 'Group selection', key: 'Mod+G' },
      { label: 'Ungroup selection', key: 'Mod+Shift+G' },
      { label: 'Align left', key: 'alignLeft' },
      { label: 'Align horizontal centers', key: 'alignCenter' },
      { label: 'Align right', key: 'alignRight' },
      { label: 'Align top', key: 'alignTop' },
      { label: 'Align vertical centers', key: 'alignMiddle' },
      { label: 'Align bottom', key: 'alignBottom' },
      { label: 'Distribute horizontally', key: 'distributeHorizontal' },
      { label: 'Distribute vertically', key: 'distributeVertical' },
      { label: 'Delete selection', key: 'Delete' },
      { label: 'Delete selection', key: 'Backspace' },
      { label: 'Move earlier in a vertical stack', key: 'ArrowUp' },
      { label: 'Move later in a vertical stack', key: 'ArrowDown' },
      { label: 'Move earlier in a horizontal stack', key: 'ArrowLeft' },
      { label: 'Move later in a horizontal stack', key: 'ArrowRight' },
    ],
  },
});

/**
 * Defines Studio's keybindings once. `keys` are the chords that code listens
 * for by name; `bindings` lists every binding by scope for the keybindings
 * settings, naming a shared key or giving a chord directly.
 */
function createKeybindings<
  const TKeys extends Record<string, HotkeyChord>,
  TScope extends string,
>(options: CreateKeybindingsOptions<TKeys, TScope>) {
  const { keys, bindings } = options;
  const scopes = options.scopes.options;
  const isKeyName: IsKeyNameFn<TKeys> = (
    key,
  ): key is Extract<keyof TKeys, string> => Object.hasOwn(keys, key);
  const resolve: ResolveKeyFn<TKeys> = (key) =>
    // Present, since isKeyName checked that keys has it.
    (isKeyName(key) ? keys[key] : key) as never;
  const list = scopes.flatMap((scope) =>
    bindings[scope].map(({ label, key }) => ({
      label,
      key: resolve(key),
      scope,
    })),
  );

  // Types cannot catch every invalid chord, such as an unknown key name.
  for (const binding of list) {
    const result = validateHotkey(binding.key);

    if (!result.valid) {
      throw new Error(
        `Invalid key "${binding.key}" for "${binding.label}": ${result.errors.map((error) => error.reason).join(', ')}`,
      );
    }
  }

  return { keys, scopes, list };
}

/**
 * Whether a dialog has the keyboard. Panels that stay open beside the canvas
 * leave Studio's keys alone.
 */
export function hasOpenDialog() {
  return [
    ...document.querySelectorAll('[role="dialog"], [role="alertdialog"]'),
  ].some(
    (element) =>
      !element.hasAttribute('data-beside-canvas') &&
      element.getAttribute('data-state') !== 'closed' &&
      element.getClientRects().length > 0,
  );
}
