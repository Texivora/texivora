import { Button } from '@texivora/button-ui-plugin';
import { useClearNotification } from '../../routes/_studio/-hooks/clear-notification';
import type {
  DecisionNotification,
  Notification,
} from '../../routes/_studio/-utils/notifications';

export function ClearNotification({
  item,
}: {
  item: Exclude<Notification, DecisionNotification>;
}) {
  const clear = useClearNotification();

  return (
    <Button
      isIconOnly
      look='ghost'
      size='tiny'
      icon='x'
      label='Clear notification'
      isDisabled={clear.isPending}
      onPress={() => clear.mutate(item)}
    />
  );
}
