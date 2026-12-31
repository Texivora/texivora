import { type FeaturePlugin, isSamePlugin } from '@texivora/plugin-sdk';
import type { HostedPlugin } from '@texivora/plugin-sdk-react';
import { useMemo, useSyncExternalStore } from 'react';
import { z } from 'zod';
import { studioFeatures } from '../plugins';
import { studioLayout } from '../plugins/studio-layout';
import { includedFeatures } from './plugins';
import { studioVersion } from './version';

const key = 'texivora:plugins-off';
const changed = 'texivora:plugins-off';

/** A plugin that this browser leaves out. */
const pluginOff = z.strictObject({
  name: z.string(),
  /** What went wrong, for one that Studio turned off itself. */
  problem: z
    .strictObject({
      message: z.string(),
      /** How often it was tried. */
      attempts: z.int(),
      at: z.int(),
      /** The Studio that it failed in. A newer one gives it another chance. */
      version: z.string(),
    })
    .optional(),
});
type PluginOff = z.infer<typeof pluginOff>;

const kept = z.array(
  z.union([
    pluginOff,
    // How it was kept when only people could turn them off.
    z.string().transform((name): PluginOff => ({ name })),
  ]),
);

function read() {
  try {
    return localStorage.getItem(key) ?? '[]';
  } catch {
    // Without storage, none can be off.
    return '[]';
  }
}

function subscribe(onChange: () => void) {
  window.addEventListener(changed, onChange);
  window.addEventListener('storage', onChange);

  return () => {
    window.removeEventListener(changed, onChange);
    window.removeEventListener('storage', onChange);
  };
}

function parse(text: string): readonly PluginOff[] {
  try {
    return kept
      .parse(JSON.parse(text))
      .filter(({ problem }) => !problem || problem.version === studioVersion);
  } catch {
    return [];
  }
}

/** The plugins that Studio does not show in this browser. */
export function usePluginsOff() {
  // The server can't know, so a page starts with all of them.
  const text = useSyncExternalStore(subscribe, read, () => '[]');

  return useMemo(() => parse(text), [text]);
}

function keep(off: readonly PluginOff[]) {
  try {
    localStorage.setItem(key, JSON.stringify(off));
  } catch {
    // They stay on.
  }

  window.dispatchEvent(new Event(changed));
}

/** Leaves these out from now on, until someone turns them on again. */
export function turnPluginsOff(
  names: readonly string[],
  failure?: { message: string; attempts: number },
) {
  const problem = failure && {
    ...failure,
    at: Date.now(),
    version: studioVersion,
  };

  keep([
    ...parse(read()).filter(({ name }) => !names.includes(name)),
    ...names.map((name) => ({ name, ...(problem && { problem }) })),
  ]);
}

export function turnPluginsOn(names: readonly string[]) {
  keep(parse(read()).filter(({ name }) => !names.includes(name)));
}

/** Those that show something in Studio. */
export const shownPlugins: readonly FeaturePlugin[] = [
  ...includedFeatures
    .filter(({ plugin, View }) => View || plugin.contributes)
    .map(({ plugin }) => plugin),
  ...studioFeatures,
  studioLayout,
].toSorted((one, other) => one.name.localeCompare(other.name));

/** Whether Studio can go on without a plugin. */
export function canTurnOff(plugin: FeaturePlugin) {
  return shownPlugins.some((shown) => isSamePlugin(shown, plugin));
}

/** How a plugin was turned off, if it was. */
export function usePluginOff(plugin: FeaturePlugin | undefined) {
  return usePluginsOff().find(({ name }) => name === plugin?.name);
}

/** Whether this browser shows a plugin, for what draws a part of it by name. */
export function useIsPluginOn(plugin: FeaturePlugin) {
  return !usePluginOff(plugin);
}

/** `plugins` without those that are off. What isn't listed there stays. */
export function usePluginsOn(plugins: readonly HostedPlugin[]) {
  const off = usePluginsOff();

  return useMemo(
    () =>
      plugins.filter(
        ({ plugin }) =>
          !off.some(({ name }) => name === plugin.name) ||
          // One that lists no parts of Studio can have the same name.
          !shownPlugins.some((shown) => isSamePlugin(shown, plugin)),
      ),
    [plugins, off],
  );
}
