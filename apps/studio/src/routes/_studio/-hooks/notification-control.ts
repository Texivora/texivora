import { useMutation, useQueryClient } from '@tanstack/react-query';
import { controlSampleJob } from '../../../server/functions';
import { notify } from '../-utils/notify';

export function useNotificationControl() {
  const client = useQueryClient();

  return useMutation({
    mutationFn: controlSampleJob,
    onSuccess: () => client.invalidateQueries({ queryKey: ['notifications'] }),
    onError: () =>
      notify.error('Could not update notification', 'Please try again.'),
  });
}
