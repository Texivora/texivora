import { useQuery } from '@tanstack/react-query';
import { fetchDeployedVersion, studioVersion } from '../../lib/version';

const checkInterval = 5 * 60 * 1000;

export function useNewVersion() {
  const { data, dataUpdatedAt } = useQuery({
    queryKey: ['studio-version'],
    queryFn: ({ signal }) => fetchDeployedVersion(signal),
    refetchInterval: checkInterval,
    refetchOnWindowFocus: true,
  });
  const outdated = !!data && data.version !== studioVersion;

  return {
    newVersion: outdated ? data.version : null,
    /** What changed since the running version, newest first. */
    notes: outdated ? data.notes : [],
    /** How many older versions the notes leave out. */
    earlier: outdated ? data.earlier : 0,
    checkedAt: dataUpdatedAt,
  };
}
