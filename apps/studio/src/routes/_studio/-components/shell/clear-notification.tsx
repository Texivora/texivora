import { X } from 'lucide-react';
import { useClearNotification } from '../../-hooks/clear-notification';
import type { Notification } from '../../-utils/notifications';
import { NotificationAction } from './notification-action';

export function ClearNotification({ item }: { item: Notification }) {
  const clear = useClearNotification();

  return (
    <NotificationAction
      label='Clear notification'
      disabled={clear.isPending}
      onClick={() => clear.mutate(item)}
    >
      <X />
    </NotificationAction>
  );
}
