import { views as baseViews } from '@texivora/base-ui-plugin/views';
import { core } from '@texivora/core-plugin';
import { featuresIn, personActions } from '@texivora/core-plugin/features';
import { ownerActions } from '@texivora/kernel';
import {
  type CapabilityRef,
  type FeaturePlugin,
  isSamePlugin,
  resolveCapability,
} from '@texivora/plugin-sdk';
import type {
  AskedCapability,
  DefinedViews,
  HostedPlugin,
} from '@texivora/plugin-sdk-react';
import { views as sidebarViews } from '@texivora/sidebar-ui-plugin/views';
import { type ComponentProps, createElement, use } from 'react';

const features = featuresIn(
  import.meta.glob<Record<string, unknown>>(
    '../../../../plugins/*/src/index.ts',
    { eager: true },
  ),
);
const views = import.meta.glob<DefinedViews>(
  '../../../../plugins/*/src/views.tsx',
  { import: 'views' },
);

/** Draws a plugin at once if its views were loaded before, unlike `lazy`. */
export function drawnWith(load: () => Promise<DefinedViews>) {
  let loading: Promise<DefinedViews> | undefined;
  let loaded: DefinedViews | undefined;

  function loadOnce() {
    loading ??= load().then((views) => {
      loaded = views;

      return views;
    });

    return loading;
  }

  function PluginViews(props: ComponentProps<DefinedViews['View']>) {
    return createElement((loaded ?? use(loadOnce())).View, props);
  }

  return { View: PluginViews, loadOnce };
}

const drawnFeatures = features.map(({ plugin, path }) => {
  const load = views[path.replace(/index\.ts$/, 'views.tsx')];

  return { plugin, ...(load && drawnWith(load)) };
});

/**
 * The features that come with Texivora, for Studio to draw. A plugin has its
 * definition in `src/index.ts` and what draws it in `src/views.tsx`, so adding
 * one changes nothing here. The views load when one is first drawn, or before
 * that with `loadViews`.
 */
export const includedFeatures = drawnFeatures.map(({ plugin, View }) => ({
  plugin,
  ...(View && { View }),
})) satisfies readonly HostedPlugin[];

/** All that Studio can draw: those features, and the UI plugins with code. */
export const hostedPlugins: readonly HostedPlugin[] = [
  ...includedFeatures,
  ...baseViews,
  ...sidebarViews,
];

/**
 * Loads what draws a plugin, so its own loading state is there at once. Not
 * being able to shows where the plugin is drawn.
 */
export async function loadViews(plugin: FeaturePlugin) {
  await drawnFeatures
    .find((feature) => isSamePlugin(feature.plugin, plugin))
    ?.loadOnce?.()
    .catch(() => undefined);
}

/** What the server calls a plugin that every workspace has. */
export function builtInId(plugin: FeaturePlugin) {
  return features.find((feature) => isSamePlugin(feature.plugin, plugin))
    ?.folder;
}

/** What the server calls a query or action that `plugin` refers to. */
export function actionNameOf(plugin: FeaturePlugin, capability: CapabilityRef) {
  const { owner, name } = resolveCapability(plugin, capability);

  return `${builtInId(owner)}.${name}`;
}

/**
 * Whether someone can use a query or action of a plugin, with what their role
 * allows in a project.
 */
export function canUse(
  allowed: readonly string[],
  { plugin, name }: Pick<AskedCapability, 'plugin' | 'name'>,
) {
  return (
    // What the core offers is for everyone, and so is what only happens in
    // their own browser.
    isSamePlugin(plugin, core) ||
    (plugin.queries?.[name] ?? plugin.actions?.[name])?.browser ||
    allowed.includes(`${builtInId(plugin)}.${name}`)
  );
}

/** Whether someone can use what a plugin contributes. */
export function canUseContribution(
  allowed: readonly string[],
  {
    plugin,
    needs,
  }: { plugin: FeaturePlugin; needs?: CapabilityRef | undefined },
) {
  if (!needs) {
    return true;
  }

  const { owner, name } = resolveCapability(plugin, needs);

  return canUse(allowed, { plugin: owner, name });
}

/** What the owner of a workspace can let others do. */
export const grantableActions = personActions(features).filter(
  ({ name }) => !ownerActions.some((action) => action === name),
);
