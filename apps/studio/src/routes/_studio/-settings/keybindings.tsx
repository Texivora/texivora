import {
  SettingsGroup,
  SettingsSection,
  SettingsTitle,
} from '@texivora/ui/components/settings';
import { keybindings } from '../-utils/keybindings';
import { Shortcut } from '../projects/-components/editor/shortcut';
import { KeybindingsSettingsLayout } from './layout';

export function KeybindingsSettings() {
  return (
    <KeybindingsSettingsLayout>
      {['Studio', 'Project', 'Canvas'].map((scope) => (
        <SettingsSection key={scope}>
          <SettingsTitle>{scope}</SettingsTitle>
          <SettingsGroup>
            {keybindings
              .filter((binding) => binding.scope === scope)
              .map((binding) => (
                <div
                  key={binding.key}
                  className='flex items-center justify-between gap-4 p-4 text-sm'
                >
                  <span>{binding.label}</span>
                  <Shortcut hotkey={binding.key} />
                </div>
              ))}
          </SettingsGroup>
        </SettingsSection>
      ))}
      <p className='text-sm text-muted-foreground'>
        Shift-click toggles element selection. Ctrl/Cmd + mouse wheel zooms the
        canvas. Middle-click closes a tab. Canvas tools keep normal text-entry
        keys available while typing.
      </p>
    </KeybindingsSettingsLayout>
  );
}
