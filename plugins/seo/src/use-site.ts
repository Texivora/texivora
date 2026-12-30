import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isPluginError } from '@texivora/plugin-sdk';
import { usePlugin } from '@texivora/plugin-sdk-react';
import { type SiteDetails, seo } from './index';

function siteKey(appId: string) {
  return ['seo', 'site', appId];
}

/** What was chosen for a site. */
export function useSite(appId: string) {
  const { query } = usePlugin(seo);

  return useQuery({
    queryKey: siteKey(appId),
    queryFn: () => query('site', { appId }),
  });
}

export function useSaveSite(appId: string) {
  const { action } = usePlugin(seo);
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (details: SiteDetails) =>
      action('saveSite', { appId, details }),
    onSuccess: (_, details) =>
      queryClient.setQueryData(siteKey(appId), details),
  });
}

/** Why a change failed, in words for the person who made it. */
export function reasonOf(error: unknown) {
  return (
    (isPluginError(error) ? error.reason : undefined) ??
    'That did not work. Please try again.'
  );
}
