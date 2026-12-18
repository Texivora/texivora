import type { QueryClient } from '@tanstack/react-query';
import { startSampleJob as enqueue } from '../../../server/functions';
import { notify } from './notify';

type SampleRequest = {
  id: string;
  projectId: string;
  partId: string;
  collectionId: string;
  collection: string;
  project: string;
  count: number;
};

/** Submit once. Work and retries belong to the durable server Workflow. */
export function startSampleJob(
  request: SampleRequest,
  prompt: string,
  client: QueryClient,
) {
  notify.success(
    'Adding sample data',
    `${request.collection} · ${request.project}`,
  );

  return enqueue({
    data: {
      id: request.id,
      projectId: request.projectId,
      partId: request.partId,
      collectionId: request.collectionId,
      count: request.count,
      prompt,
    },
  })
    .then(() => client.invalidateQueries({ queryKey: ['notifications'] }))
    .catch(() => {
      notify.error(
        'Could not confirm submission',
        'Check notifications before trying again.',
      );
      void client.invalidateQueries({ queryKey: ['notifications'] });
    });
}
