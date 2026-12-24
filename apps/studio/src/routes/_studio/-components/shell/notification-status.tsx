import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@texivora/ui/components/tooltip';
import { cn } from '@texivora/ui/lib/utils';
import {
  CircleAlert,
  CircleCheck,
  CircleDashed,
  CirclePause,
  CircleStop,
  Clock3,
  LoaderCircle,
} from 'lucide-react';
import type { Notification } from '../../-utils/notifications';

export const notificationStates = {
  completed: {
    label: 'Completed',
    Icon: CircleCheck,
    color: 'text-emerald-600 dark:text-emerald-400',
  },
  failed: {
    label: 'Failed',
    Icon: CircleAlert,
    color: 'text-destructive',
  },
  waiting: {
    label: 'Waiting for capacity',
    Icon: Clock3,
    color: 'text-amber-600 dark:text-amber-400',
  },
  paused: {
    label: 'Paused',
    Icon: CirclePause,
    color: 'text-amber-600 dark:text-amber-400',
  },
  stopped: {
    label: 'Stopped',
    Icon: CircleStop,
    color: 'text-muted-foreground',
  },
  queued: {
    label: 'Queued',
    Icon: CircleDashed,
    color: 'text-muted-foreground',
  },
  running: {
    label: 'In progress',
    Icon: LoaderCircle,
    color: 'text-blue-600 dark:text-blue-400',
  },
};
export type NotificationState = keyof typeof notificationStates;

export function notificationState(item: Notification): NotificationState {
  if (item.kind === 'plugin' || item.status === 'completed') {
    return item.status;
  }

  if (item.command === 'stopped') {
    return 'stopped';
  }

  if (item.status === 'failed') {
    return 'failed';
  }

  if (item.command === 'paused') {
    return 'paused';
  }

  return item.providerWaitUntil ? 'waiting' : item.status;
}

export function NotificationStatus({
  state,
  className,
}: {
  state: NotificationState;
  className?: string;
}) {
  const { Icon, label, color } = notificationStates[state];

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span
          tabIndex={0}
          className={cn('inline-flex shrink-0', color, className)}
        >
          <Icon
            role='img'
            aria-label={label}
            className={cn(
              'size-4',
              state === 'running' && 'animate-spin motion-reduce:animate-none',
            )}
          />
        </span>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
