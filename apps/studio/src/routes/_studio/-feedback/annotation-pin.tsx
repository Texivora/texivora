import { Button } from '@texivora/ui/components/button';
import { cn } from '@texivora/ui/lib/utils';

/** Numbered marker on an annotated element. Left out of screenshots, like all feedback UI. */
export function AnnotationPin({
  number,
  active = false,
  className,
  ...props
}: React.ComponentProps<typeof Button> & { number: number; active?: boolean }) {
  return (
    <Button
      type='button'
      size='icon-sm'
      data-feedback-ui
      data-above-dialogs
      aria-label={`Edit annotation ${number}`}
      className={cn(
        'pointer-events-auto absolute z-70 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-orange-600 text-[0.7rem] font-semibold text-white shadow-md hover:scale-110 hover:bg-orange-500',
        active && 'ring-2 ring-orange-300',
        className,
      )}
      {...props}
    >
      {number}
    </Button>
  );
}
