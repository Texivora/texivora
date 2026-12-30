import type { QueryClient } from '@tanstack/react-query';
import { type LinkOptions, linkOptions } from '@tanstack/react-router';
import {
  appDraftsQueryOptions,
  refreshApp,
} from '../projects/-utils/app-drafts';
import { pluginAddress, refreshPlugins } from '../projects/-utils/plugins';
import { themeQueryOptions } from '../projects/-utils/theme';
import type { SavedNotification } from './notifications';

/** What an agent did by itself, such as “Codex changed Website”. */
export function savedTitle({ agent, change, name }: SavedNotification) {
  switch (change) {
    case 'theme':
      return `${agent} changed the theme`;
    case 'app':
      return `${agent} added ${name}`;
    case 'edits':
      return `${agent} changed ${name}`;
    case 'plugin':
      return `${agent} installed ${name}`;
  }
}

/** Where someone looks at what an agent saved. */
export function savedLink({
  projectId,
  change,
  resourceId,
}: SavedNotification): LinkOptions {
  switch (change) {
    case 'theme':
      return linkOptions({
        to: '/projects/$projectId/$screen',
        params: { projectId, screen: 'theme' },
      });
    case 'plugin':
      return linkOptions({
        to: '/projects/$projectId/plugins/$pluginId',
        params: { projectId, pluginId: resourceId },
      });
    default:
      return linkOptions({
        to: '/projects/$projectId/apps/$partId',
        params: { projectId, partId: resourceId },
      });
  }
}

/** Reads again what an agent saved while Studio was open. */
export function refreshSaved(
  { projectId, change, resourceId }: SavedNotification,
  client: QueryClient,
) {
  switch (change) {
    case 'theme':
      return client.invalidateQueries({
        queryKey: themeQueryOptions(projectId).queryKey,
      });
    case 'plugin':
      return refreshPlugins(client, projectId);
    default:
      return Promise.all([
        refreshApp(client, projectId, resourceId),
        client.invalidateQueries({
          ...appDraftsQueryOptions(projectId),
          exact: true,
        }),
      ]);
  }
}
