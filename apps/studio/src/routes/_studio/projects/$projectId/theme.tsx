import { createFileRoute } from '@tanstack/react-router';
import { contributionsTo } from '@texivora/plugin-sdk';
import { theme } from '@texivora/theme-plugin';
import { z } from 'zod';
import { includedFeatures, loadViews } from '../../../../lib/plugins';
import { fontsQueryOptions } from '../-utils/fonts';
import { themeQueryOptions } from '../-utils/theme';
import { renderProjectPane } from './-layout';

const renderTheme = renderProjectPane.forResource('theme');

const themeSearch = z.object({
  /** The theme an agent proposed, opened in the import steps. */
  proposal: z.uuid().optional().catch(undefined),
});

export const Route = createFileRoute('/_studio/projects/$projectId/theme')({
  validateSearch: themeSearch,
  loader: async ({ context: { queryClient }, params: { projectId } }) => {
    const [saved] = await Promise.all([
      queryClient.ensureQueryData(themeQueryOptions(projectId)),
      queryClient.ensureQueryData(fontsQueryOptions(projectId)),
      ...includedFeatures
        .filter(
          ({ plugin }) => contributionsTo(plugin, theme, 'sections').length > 0,
        )
        .map(({ plugin }) => loadViews(plugin)),
    ]);

    return saved;
  },
  ...renderTheme({ component: '*' }),
});
