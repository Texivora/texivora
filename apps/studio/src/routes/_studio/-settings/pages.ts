import { useContributions } from '@texivora/plugin-sdk-react';
import { studio } from '@texivora/studio-plugin';
import { settingsPageKey } from './location';
import { useSettings } from './use-settings';

/**
 * The pages that plugins bring, by their label. The key of a page is its
 * address, so of two with the same one only the first is there.
 */
export function useSettingsPages() {
  const pages = useContributions(studio, 'settingsPages').filter(
    ({ key }, index, all) =>
      settingsPageKey.test(key) &&
      all.findIndex((page) => page.key === key) === index,
  );

  return pages.toSorted((one, other) =>
    one.value.label.localeCompare(other.value.label),
  );
}

/** The one that is open, if a plugin has it. */
export function useSettingsPage() {
  const { section } = useSettings();

  return useSettingsPages().find(({ key }) => key === section);
}
