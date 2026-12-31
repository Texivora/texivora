import { useMutation, useQueryClient } from '@tanstack/react-query';
import { clearAgentSave, controlSampleJob } from '../../../server/functions';
import type {
  DecisionNotification,
  Notification,
} from '../-utils/notifications';
import { notify } from '../-utils/notify';
import { clearInstall } from '../projects/-utils/plugin-installs';

async function clearNotification(
  item: Exclude<Notification, DecisionNotification>,
) {
  if (item.kind === 'plugin') {
    clearInstall(item);

    return;
  }

  if (item.kind === 'saved') {
    await clearAgentSave({ data: { id: item.id } });

    return;
  }

  await controlSampleJob({ data: { id: item.id, action: 'clear' } });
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
