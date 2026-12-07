import { queryOptions } from '@tanstack/react-query';
import { listNotes, listPlugins } from '../../../../server/functions';

export function pluginQueryOptions(applicationId: string) {
  return queryOptions({
    queryKey: ['plugins', applicationId],
    queryFn: () => listPlugins({ data: { applicationId } }),
    staleTime: 0,
    refetchOnMount: 'always',
  });
}

export function notesQueryOptions(
  applicationId: string,
  installationId: string,
  cursor?: string,
) {
  return queryOptions({
    queryKey: ['notes', applicationId, installationId, cursor ?? ''],
    queryFn: () =>
      listNotes({
        data: {
          applicationId,
          installationId,
          value: { limit: 20, ...(cursor ? { cursor } : {}) },
        },
      }),
    staleTime: 0,
    refetchOnMount: 'always',
  });
}
