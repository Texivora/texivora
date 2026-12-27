import { toast } from '@texivora/ui/components/sonner';
import type { ReactNode } from 'react';

/** Short enough to stay out of the way; errors stay a little longer to read. */
const durations = { success: 3000, error: 4000, warning: 8000 } as const;

/**
 * Brief notices about the outcome of an action. Callers use this instead of
 * toasts directly, so a notification plugin can replace it later.
 */
export const notify = {
  success: (title: string, description?: string) =>
    toast.success(title, {
      duration: durations.success,
      ...(description ? { description } : {}),
    }),
  /** Done, with something the owner should know about. */
  warning: (title: string, description?: string) =>
    toast.warning(title, {
      duration: durations.warning,
      ...(description ? { description } : {}),
    }),
  error: (title: string, description?: string) =>
    toast.error(title, {
      duration: durations.error,
      ...(description ? { description } : {}),
    }),
  /**
   * News that stays until the person closes it. Another one with the same ID
   * takes its place.
   */
  news: (
    id: string,
    title: string,
    options: { description: ReactNode; action: ReactNode; onClose: () => void },
  ) =>
    toast.info(title, {
      id,
      duration: Number.POSITIVE_INFINITY,
      description: options.description,
      action: options.action,
      onDismiss: options.onClose,
    }),
  dismiss: (id: string) => toast.dismiss(id),
};
