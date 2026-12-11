import { toast } from '@texivora/ui/components/sonner';

/** Short enough to stay out of the way; errors stay a little longer to read. */
const durations = { success: 3000, error: 4000 } as const;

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
  error: (title: string, description?: string) =>
    toast.error(title, {
      duration: durations.error,
      ...(description ? { description } : {}),
    }),
};
