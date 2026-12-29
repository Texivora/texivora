import { CatchBoundary } from '@tanstack/react-router';
import {
  contributionsTo,
  isSamePlugin,
  resolveView,
} from '@texivora/plugin-sdk';
import { studio } from '@texivora/studio-plugin';
import { Suspense } from 'react';
import { includedFeatures } from '../../../../lib/plugins';

/** What plugins put in a placeholder of Studio, with what draws each one. */
function contentsOf(name: keyof typeof studio.offers) {
  return includedFeatures.flatMap(({ plugin }) =>
    contributionsTo(plugin, studio, name).flatMap(({ key, value }) => {
      const view = resolveView(plugin, value.view);
      const View = includedFeatures.find((feature) =>
        isSamePlugin(feature.plugin, view.owner),
      )?.View;

      return View ? [{ id: `${plugin.name} ${key}`, view, View }] : [];
    }),
  );
}

const contents = {
  rail: contentsOf('rail'),
  settingsEnd: contentsOf('settingsEnd'),
};

/** Draws what plugins put here. One that fails leaves the others alone. */
export function StudioPlaceholder({ name }: { name: keyof typeof contents }) {
  return contents[name].map(({ id, view, View }) => (
    <CatchBoundary key={id} getResetKey={() => id} errorComponent={() => null}>
      <Suspense>
        <View view={view} />
      </Suspense>
    </CatchBoundary>
  ));
}
