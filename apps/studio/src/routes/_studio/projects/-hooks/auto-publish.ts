import { useMutation, useQueryClient } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { setAutoPublish } from '../../../../server/functions';
import { notify } from '../../-utils/notify';
import { releasesKey } from '../-utils/releases';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** Turns publishing with each save on or off for a live site. */
export function useAutoPublish(partId: string) {
  const { projectId } = projectRoute.useParams();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (autoPublish: boolean) =>
      setAutoPublish({ data: { projectId, partId, autoPublish } }),
    onSuccess: async ({ autoPublish }) => {
      notify.success(
        autoPublish ? 'Auto publish is on' : 'Auto publish is off',
      );
      await queryClient.invalidateQueries({ queryKey: releasesKey(projectId) });
    },
    onError: (cause) =>
      notify.error('Auto publish could not be changed', cause.message),
  });
}
