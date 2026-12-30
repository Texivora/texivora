import { useContributions } from '@texivora/plugin-sdk-react';
import { studio } from '@texivora/studio-plugin';
import { useSettings } from './use-settings';

/** The pages that plugins bring, by their label. */
export function useSettingsPages() {
  return useContributions(studio, 'settingsPages').toSorted((one, other) =>
    one.value.label.localeCompare(other.value.label),
  );
}

/** The one that is open, if a plugin has it. */
export function useSettingsPage() {
  const { section } = useSettings();

  return useSettingsPages().find(({ key }) => key === section);
}
