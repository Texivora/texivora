import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  controlSampleJob,
  dismissPluginInstall,
} from '../../../server/functions';
import type { Notification } from '../-utils/notifications';
import { notify } from '../-utils/notify';

async function clearNotification({ id, kind }: Notification) {
  if (kind === 'plugin') {
    await dismissPluginInstall({ data: { installId: id } });

    return;
  }

  await controlSampleJob({ data: { id, action: 'clear' } });
}

/** Takes a finished notification off the list, for good. */
export function useClearNotification() {
  const client = useQueryClient();

  return useMutation({
    mutationFn: clearNotification,
    onSuccess: () => client.invalidateQueries({ queryKey: ['notifications'] }),
    onError: () =>
      notify.error('Could not update notification', 'Please try again.'),
  });
}
