import { useQuery } from '@tanstack/react-query';
import { useCore } from '@texivora/core-plugin/react';

const checkInterval = 5 * 60 * 1000;

/** The running and the newest version, checked again every few minutes. */
export function useVersions() {
  const core = useCore();
  const { data, isFetching, isError, refetch } = useQuery({
    queryKey: ['updates', 'versions'],
    queryFn: () => core.query('versions'),
    refetchInterval: checkInterval,
    refetchOnWindowFocus: true,
    // Offline it fails, rather than wait and look as if it had checked.
    networkMode: 'always',
    retry: 1,
  });

  return {
    versions: data,
    hasUpdate: Boolean(data && data.newest !== data.running),
    isChecking: isFetching,
    hasFailed: isError,
    check: refetch,
  };
}
