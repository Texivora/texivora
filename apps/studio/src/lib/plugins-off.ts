import { type FeaturePlugin, isSamePlugin } from '@texivora/plugin-sdk';
import type { HostedPlugin } from '@texivora/plugin-sdk-react';
import { useMemo, useSyncExternalStore } from 'react';
import { z } from 'zod';
import { studioFeatures } from '../plugins';
import { studioLayout } from '../plugins/studio-layout';
import { includedFeatures } from './plugins';

const key = 'texivora:plugins-off';
const changed = 'texivora:plugins-off';
const names = z.array(z.string());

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

function parse(text: string): readonly string[] {
  try {
    return names.parse(JSON.parse(text));
  } catch {
    return [];
  }
}

/** The names of the plugins that Studio does not show in this browser. */
export function usePluginsOff() {
  // The server can't know, so a page starts with all of them.
  const text = useSyncExternalStore(subscribe, read, () => '[]');

  return useMemo(() => parse(text), [text]);
}

export function keepPluginsOff(off: readonly string[]) {
  try {
    localStorage.setItem(key, JSON.stringify(off));
  } catch {
    // They stay on.
  }

  window.dispatchEvent(new Event(changed));
}

/** Those that show something in Studio. */
export const shownPlugins: readonly FeaturePlugin[] = [
  ...includedFeatures
    .filter(({ plugin, View }) => View || plugin.contributes)
    .map(({ plugin }) => plugin),
  ...studioFeatures,
  studioLayout,
].toSorted((one, other) => one.name.localeCompare(other.name));

/** Whether this browser shows a plugin, for what draws a part of it by name. */
export function useIsPluginOn({ name }: FeaturePlugin) {
  return !usePluginsOff().includes(name);
}

/** `plugins` without those that are off. What isn't listed there stays. */
export function usePluginsOn(plugins: readonly HostedPlugin[]) {
  const off = usePluginsOff();

  return useMemo(
    () =>
      plugins.filter(
        ({ plugin }) =>
          !off.includes(plugin.name) ||
          !shownPlugins.some((shown) => isSamePlugin(shown, plugin)),
      ),
    [plugins, off],
  );
}
