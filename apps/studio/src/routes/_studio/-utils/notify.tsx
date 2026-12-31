import { toast } from '@texivora/ui/components/sonner';
import { type ReactNode, useEffect, useRef } from 'react';

/** Short enough to stay out of the way; errors stay a little longer to read. */
const durations = {
  success: 3000,
  error: 4000,
  warning: 8000,
  done: 10_000,
} as const;

/** Says when its content gets another size. */
function Growing({
  onResize,
  children,
}: {
  onResize: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!ref.current) {
      return;
    }

    const observer = new ResizeObserver(onResize);
    observer.observe(ref.current);

    return () => observer.disconnect();
  }, [onResize]);

  return (
    <div ref={ref} className='text-foreground'>
      {children}
    </div>
  );
}

function showProblem(id: string, title: ReactNode, content: ReactNode) {
  // A toast measures itself only when it is given something new, and the ones
  // below it move by that.
  function show() {
    toast.error(title, {
      id,
      duration: Number.POSITIVE_INFINITY,
      description: <Growing onResize={show}>{content}</Growing>,
      // It is as high as what is in it, also while that opens.
      className: 'data-[expanded=true]:h-auto! data-[front=true]:h-auto!',
      classNames: { content: 'w-full', icon: 'mt-0.5 self-start' },
    });
  }

  show();
}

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
  /** Another one with the same ID takes its place. */
  error: (title: string, description?: string, id?: string) =>
    toast.error(title, {
      ...(id ? { id } : {}),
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
    options: { content: ReactNode; onClose: () => void },
  ) =>
    toast.info(title, {
      id,
      duration: Number.POSITIVE_INFINITY,
      description: options.content,
      classNames: { content: 'w-full' },
      onDismiss: options.onClose,
    }),
  /**
   * Something broke, which stays until the person has seen it. Its content can
   * have parts that open.
   */
  problem: showProblem,
  /** Something that was done for the person, with what it was. */
  done: (id: string, title: string, content: ReactNode) =>
    toast.success(title, {
      id,
      duration: durations.done,
      description: content,
      classNames: { content: 'w-full' },
    }),
  dismiss: (id: string) => toast.dismiss(id),
};
