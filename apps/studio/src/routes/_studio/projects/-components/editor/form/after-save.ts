import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import type { savePage } from '../../../../../../server/functions';
import { hasOpenDialog } from '../../../../-utils/keybindings';
import { notify } from '../../../../-utils/notify';
import { useProjectPermission } from '../../../-hooks/project-access';
import {
  offerPublishing,
  releasesQueryOptions,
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
    if (autoPublish?.published) {
      notify.success(
        'Saved and published',
        `Release #${autoPublish.releaseNumber} is live.`,
      );
    } else if (autoPublish) {
      notify.error(
        'Saved, but the site was not published',
        autoPublish.message,
      );
    }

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
