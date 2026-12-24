import { useMutation, useQueryClient } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { publishSite } from '../../../../server/functions';
import { notify } from '../../-utils/notify';
import { releasesKey } from '../-utils/releases';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

export type PublishInput = { siteSlug?: string; autoPublish?: boolean };

/** Publishes a Web app's saved pages as its live site. */
export function usePublishSite(partId: string) {
  const { projectId } = projectRoute.useParams();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (input: PublishInput) =>
      publishSite({ data: { projectId, partId, ...input } }),
    onSuccess: async ({ release }) => {
      notify.success('Site published', `Release #${release.number} is live.`);
      await queryClient.invalidateQueries({ queryKey: releasesKey(projectId) });
    },
    onError: (cause) => notify.error('Publish failed', cause.message),
  });
}
