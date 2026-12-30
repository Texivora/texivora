import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import type { savePage } from '../../../../../../server/functions';
import { hasOpenDialog } from '../../../../-utils/keybindings';
import { useProjectPermission } from '../../../-hooks/project-access';
import {
  offerPublishing,
  releasesQueryOptions,
  tellPublished,
} from '../../../-utils/releases';

/** What publishing did after a save: null when it was not attempted. */
type AutoPublishResult = Awaited<ReturnType<typeof savePage>>['autoPublish'];

/**
 * What follows saving a page by hand: saying what publishing did, and
 * offering it on the first save of a project that was never published.
 */
export function useAfterSave(projectId: string, partId: string) {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const canPublish = useProjectPermission('workspace.publishSite');

  return async (
    autoPublish: AutoPublishResult,
    // Only where the app itself is open can its publishing be.
    { offers = true }: { offers?: boolean } = {},
  ) => {
    tellPublished('Saved', autoPublish ? [autoPublish] : []);

    if (!offers || !canPublish) {
      return;
    }

    const releases = await queryClient
      .fetchQuery(releasesQueryOptions(projectId, partId))
      .catch(() => null);

    if (
      releases?.sitesUrl &&
      releases.releases.length === 0 &&
      !hasOpenDialog() &&
      offerPublishing(projectId)
    ) {
      await navigate({
        to: '.',
        resetScroll: false,
        search: (previous) => ({ ...previous, panel: 'publish' }),
      });
    }
  };
}
