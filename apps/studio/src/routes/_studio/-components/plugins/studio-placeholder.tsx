import { CatchBoundary } from '@tanstack/react-router';
import {
  contributionsTo,
  type FeaturePlugin,
  isSamePlugin,
  resolveView,
  type View,
} from '@texivora/plugin-sdk';
import { studio } from '@texivora/studio-plugin';
import { Suspense } from 'react';
import { includedFeatures } from '../../../../lib/plugins';

/** What plugins put in a placeholder of Studio. */
function contentsOf(name: keyof typeof studio.offers) {
  return includedFeatures.flatMap(({ plugin }, index) =>
    contributionsTo(plugin, studio, name).map(({ key, value: { view } }) => ({
      // Two plugins can have the same name and use the same key.
      id: `${index}.${key}`,
      plugin,
      view,
    })),
  );
}

const contents = {
  rail: contentsOf('rail'),
  settingsEnd: contentsOf('settingsEnd'),
};

function PluginView({ plugin, view }: { plugin: FeaturePlugin; view: View }) {
  const resolved = resolveView(plugin, view);
  const feature = includedFeatures.find((known) =>
    isSamePlugin(known.plugin, resolved.owner),
  );

  return feature?.View ? <feature.View view={resolved} /> : null;
}

/** Draws what plugins put here. One that fails leaves the others alone. */
export function StudioPlaceholder({ name }: { name: keyof typeof contents }) {
  return contents[name].map(({ id, plugin, view }) => (
    <CatchBoundary key={id} getResetKey={() => id} errorComponent={() => null}>
      <Suspense>
        <PluginView plugin={plugin} view={view} />
      </Suspense>
    </CatchBoundary>
  ));
}
