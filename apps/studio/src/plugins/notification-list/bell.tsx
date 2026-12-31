import { Button } from '@texivora/button-ui-plugin';
import { cn } from '@texivora/ui/lib/utils';
import { useNotifications } from '../../routes/_studio/-hooks/notifications';
import { isRunning } from '../../routes/_studio/-utils/notifications';

/** Opens the notifications, and says whether some of them need someone. */
export function Bell({
  isOpen,
  onPress,
}: {
  isOpen: boolean;
  onPress: () => unknown;
}) {
  const { notifications } = useNotifications();
  const running = notifications.filter(isRunning).length;
  const drafts = notifications.filter(({ kind }) => kind === 'draft').length;
  const saves = notifications.filter(({ kind }) => kind === 'saved').length;

  return (
    <Button
      isIconOnly
      icon='bell'
      look='ghost'
      size='small'
      label={[
        'Notifications',
        drafts > 0 && `${drafts} to review`,
        saves > 0 && `${saves} saved by agents`,
        running > 0 && `${running} running`,
      ]
        .filter(Boolean)
        .join(', ')}
      isOpen={isOpen}
      onPress={onPress}
    >
      {drafts > 0 ? (
        <span
          aria-hidden='true'
          className='absolute -top-0.5 -right-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-info px-1 text-[10px] font-semibold text-background'
        >
          {drafts}
        </span>
      ) : (
        (running > 0 || saves > 0) && (
          <span
            className={cn(
              'absolute top-0 right-0 size-2 rounded-full',
              running > 0 ? 'bg-info' : 'bg-success',
            )}
          />
        )
      )}
    </Button>
  );
}
