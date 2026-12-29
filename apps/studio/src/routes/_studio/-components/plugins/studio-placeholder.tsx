import type { PlaceholderName } from '@texivora/plugin-sdk';
import { PluginView, useContributions } from '@texivora/plugin-sdk-react';
import { studio } from '@texivora/studio-plugin';

/** Draws what plugins put here. One that fails leaves the others alone. */
export function StudioPlaceholder({
  name,
}: {
  name: PlaceholderName<typeof studio>;
}) {
  return useContributions(studio, name).map(({ id, plugin, value }) => (
    <PluginView key={id} plugin={plugin} view={value.view} />
  ));
}
