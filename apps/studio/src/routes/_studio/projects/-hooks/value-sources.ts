import { editor } from '@texivora/editor-plugin';
import { giveFrom, sourceOf } from '@texivora/editor-plugin/sources';
import { useContributions } from '@texivora/plugin-sdk-react';
import { useMemo } from 'react';

/** Every value that plugins give, with the plugin that does. */
export function useValueSources() {
  const contributions = useContributions(editor, 'values');

  return useMemo(
    () =>
      contributions.map(({ id, key, plugin, value }) => ({
        ...sourceOf(plugin, key, value),
        id,
        plugin,
      })),
    [contributions],
  );
}

/** Asks those plugins for a value, as when a site is made. */
export function useGiveValue() {
  const sources = useValueSources();

  return useMemo(() => giveFrom(sources), [sources]);
}
