import { Button } from '@texivora/ui/components/button';
import { cn } from '@texivora/ui/lib/utils';
import { Plus, X } from 'lucide-react';
import type { ComponentProps } from 'react';

/** A labelled part of a step's editor, such as its conditions. */
export function StepSection({
  className,
  ...props
}: ComponentProps<'section'>) {
  return (
    <section className={cn('flex flex-col gap-2', className)} {...props} />
  );
}

export function StepSectionTitle({
  className,
  ...props
}: ComponentProps<'h4'>) {
  return (
    <h4
      className={cn('text-xs font-medium text-muted-foreground', className)}
      {...props}
    />
  );
}

/** One row of a list in a step, such as a condition. */
export function StepRow({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div className={cn('flex items-center gap-1.5', className)} {...props} />
  );
}

/** Removes a row from a list in a step. */
export function RemoveRowButton(props: ComponentProps<typeof Button>) {
  return (
    <Button
      size='icon-xs'
      variant='ghost'
      className='shrink-0 cursor-pointer text-muted-foreground'
      {...props}
    >
      <X />
    </Button>
  );
}

/** Adds a row to a list in a step. */
export function AddRowButton({
  children,
  ...props
}: ComponentProps<typeof Button>) {
  return (
    <Button
      size='sm'
      variant='ghost'
      className='w-fit cursor-pointer text-muted-foreground'
      {...props}
    >
      <Plus className='size-4' />
      {children}
    </Button>
  );
}
