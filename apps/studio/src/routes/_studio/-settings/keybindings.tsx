import {
  ActionRow,
  ActionRowAction,
  ActionRowTitle,
} from '@texivora/action-row-ui-plugin';
import {
  SettingsGroup,
  SettingsSection,
  SettingsTitle,
} from '@texivora/ui/components/settings';
import { studioList, studioScopes } from '../-utils/keybindings';
import { Shortcut } from '../projects/-components/editor/shortcut';

export function KeybindingsSettings() {
  return (
    <>
      {studioScopes.map((scope) => (
        <SettingsSection key={scope}>
          <SettingsTitle>{scope}</SettingsTitle>
          <SettingsGroup>
            {studioList
              .filter((binding) => binding.scope === scope)
              .map((binding) => (
                <ActionRow key={`${binding.label}-${binding.key}`}>
                  <ActionRowTitle>{binding.label}</ActionRowTitle>
                  <ActionRowAction>
                    <Shortcut hotkey={binding.key} />
                  </ActionRowAction>
                </ActionRow>
              ))}
          </SettingsGroup>
        </SettingsSection>
      ))}
      <p className='text-sm text-muted-foreground'>
        Clicking an element in a group selects the group; double-click to step
        into it, or Ctrl/Cmd-click to select the element directly. Shift-click
        toggles element selection. Ctrl/Cmd + mouse wheel zooms the canvas.
        Middle-click closes a tab. Canvas tools keep normal text-entry keys
        available while typing.
      </p>
    </>
  );
}
