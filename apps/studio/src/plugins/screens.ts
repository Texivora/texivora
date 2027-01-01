import type { QueryClient } from '@tanstack/react-query';
import {
  activityReaders,
  contentEditors,
  type RequiredActions,
} from '@texivora/kernel';
import { contributionsTo, type FeaturePlugin } from '@texivora/plugin-sdk';
import { tabs } from '@texivora/tabs-plugin';
import { theme } from '@texivora/theme-plugin';
import { z } from 'zod';
import { includedFeatures, loadViews } from '../lib/plugins';
import { assetView } from '../routes/_studio/projects/-utils/asset-view';
import { assetsQueryOptions } from '../routes/_studio/projects/-utils/assets';
import { fontsQueryOptions } from '../routes/_studio/projects/-utils/fonts';
import { themeQueryOptions } from '../routes/_studio/projects/-utils/theme';
import { loadCollections } from '../routes/_studio/projects/$projectId/data/-utils/load-collections';
import { activityScreen } from './activity-screen';
import { activityQueryOptions } from './activity-screen/entries';
import { assetsScreen } from './assets-screen';
import { contentScreen } from './content-screen';
import { dataScreen } from './data-screen';
import { themeScreen } from './theme-screen';

type Loading = { queryClient: QueryClient; projectId: string };

/**
 * The screens that are plugins but still use code of Studio, with what to read
 * before one opens. An error shows on the screen itself.
 */
export const studioScreens: readonly {
  plugin: FeaturePlugin;
  /** What someone has to be able to do, to open it at all. */
  needs?: RequiredActions;
  load: (loading: Loading) => Promise<unknown>;
}[] = [
  {
    plugin: assetsScreen,
    load: ({ queryClient, projectId }) =>
      Promise.allSettled([
        import('./assets-screen/screen'),
        queryClient.ensureQueryData(assetsQueryOptions(projectId)),
      ]),
  },
  {
    plugin: contentScreen,
    needs: contentEditors,
    load: () => import('./content-screen/screen'),
  },
  {
    plugin: dataScreen,
    load: ({ queryClient, projectId }) =>
      Promise.allSettled([
        import('./data-screen/screen'),
        loadCollections(queryClient, projectId),
      ]),
  },
  {
    plugin: activityScreen,
    needs: activityReaders,
    load: ({ queryClient, projectId }) =>
      Promise.allSettled([
        import('./activity-screen/screen'),
        queryClient.ensureInfiniteQueryData(activityQueryOptions(projectId)),
      ]),
  },
  {
    plugin: themeScreen,
    load: ({ queryClient, projectId }) =>
      Promise.allSettled([
        import('./theme-screen/screen'),
        queryClient.ensureQueryData(themeQueryOptions(projectId)),
        queryClient.ensureQueryData(fontsQueryOptions(projectId)),
        ...includedFeatures
          .filter(
            ({ plugin }) =>
              contributionsTo(plugin, theme, 'sections').length > 0,
          )
          .map(({ plugin }) => loadViews(plugin)),
      ]),
  },
];

/** Loads one that has a route of its own. */
export async function loadStudioScreen(screen: string, loading: Loading) {
  await studioScreens
    .find(({ plugin }) =>
      contributionsTo(plugin, tabs, 'screens').some(
        ({ key }) => key === screen,
      ),
    )
    ?.load(loading);
}

/** What those screens keep in the address. */
export const studioScreenSearch = z.object({
  /** The theme an agent proposed, opened in the import steps. */
  proposal: z.uuid().optional().catch(undefined),
  /** The image shown in the preview; one that is gone shows an error. */
  preview: z.string().max(100).optional().catch(undefined),
  /** Which images are listed, and in what order. */
  ...assetView.shape,
  /** What a screen of a plugin has open, by a name that only it knows. */
  opened: z.string().min(1).max(200).optional().catch(undefined),
  /** The entry of the activity that is open, by its key. */
  entry: z.string().min(1).max(200).optional().catch(undefined),
  /** The first revision of a few in a row that show as that entry. */
  from: z.int().positive().optional().catch(undefined),
  /** The change of it to look at, unless a link led elsewhere. */
  change: z.string().max(200).optional().catch(undefined),
  /** Whether to look at it as it was, or as the entry left it. */
  version: z.enum(['before', 'after']).optional().catch(undefined),
  /** The file of the page to look at. */
  page: z
    .string()
    .regex(/^[a-z0-9/_.-]{1,200}$/)
    .optional()
    .catch(undefined),
});
