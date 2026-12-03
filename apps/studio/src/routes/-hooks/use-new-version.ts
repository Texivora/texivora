import { useQuery } from '@tanstack/react-query';
import { fetchDeployedVersion, studioVersion } from '../../lib/version';

const checkInterval = 5 * 60 * 1000;

export function useNewVersion() {
  const { data: version, dataUpdatedAt } = useQuery({
    queryKey: ['studio-version'],
    queryFn: ({ signal }) => fetchDeployedVersion(signal),
    refetchInterval: checkInterval,
    refetchOnWindowFocus: true,
  });

  return {
    newVersion: version && version !== studioVersion ? version : null,
    checkedAt: dataUpdatedAt,
  };
}
