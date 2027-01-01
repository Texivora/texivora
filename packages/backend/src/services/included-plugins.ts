import { createHash } from 'node:crypto';
import type { IconDrawing } from '@texivora/kernel';
import type { LoadedPlugin, Plugin } from '@texivora/plugin-sdk';
import { elementActionsOf } from './element-actions';
import type { IncludedRelease } from './included-releases';

/** A plugin that comes with Texivora, which any project can install. */
export type IncludedPlugin = {
  id: string;
  plugin: Plugin & Pick<LoadedPlugin, 'describe'>;
  /** What the icons that it names draw. */
  icons: Record<string, IconDrawing>;
};

const plugins = import.meta.glob<IncludedPlugin>(
  '../../../../plugins/*/src/included.ts',
  { eager: true, import: 'included' },
);
const releases = import.meta.glob<readonly IncludedRelease[]>(
  '../../../../plugins/*/releases.json',
  { eager: true, import: 'default' },
);

/** Identifies the saved release even when a JSON object's keys are reordered. */
function releaseDigest(id: string, release: IncludedRelease) {
  const contents = JSON.stringify({ id, release }, (_, value: unknown) => {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) {
      return value;
    }

    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, (value as Record<string, unknown>)[key]]),
    );
  });

  return `sha256:${createHash('sha256').update(contents).digest('hex')}`;
}

/**
 * The plugins that come with Texivora. Each has a `src/included.ts` and its
 * generated `releases.json`, so adding one changes nothing here.
 */
export const includedPlugins = Object.entries(plugins).flatMap(
  ([path, included]) => {
    const history = (
      releases[path.replace('src/included.ts', 'releases.json')] ?? []
    ).map((release) => ({
      ...release,
      digest: releaseDigest(included.id, release),
    }));
    const [newest] = history;

    if (!newest) {
      throw new Error(`Run pnpm plugins:release to give ${path} a version.`);
    }

    const { version, digest } = newest;
    // Read from its code, so that a change shows before it has a version.
    const elementActions = elementActionsOf(included.plugin, included.icons);

    return {
      ...included,
      version,
      digest,
      elementActions,
      releases: history,
    };
  },
);

/** The version that a project installed, which stays as it was then. */
export function installedRelease(id: string, version: string, digest: string) {
  return includedPlugins
    .find((plugin) => plugin.id === id)
    ?.releases.find(
      (release) =>
        release.version === version &&
        // Installations made before content digests pinned only the version.
        (release.digest === digest || digest === `texivora:${version}`),
    );
}
