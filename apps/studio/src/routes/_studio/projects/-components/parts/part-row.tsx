import { Button } from '@texivora/ui/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@texivora/ui/components/dropdown-menu';
import { cn } from '@texivora/ui/lib/utils';
import { MoreHorizontal } from 'lucide-react';
import type { ComponentProps } from 'react';

/** A part in the project sidebar's parts list. */
export function PartRow({ className, ...props }: ComponentProps<'li'>) {
  return <li className={cn('mb-1', className)} {...props} />;
}

export function PartRowHeader({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn('group/part flex items-center gap-0.5', className)}
      {...props}
    />
  );
}

/** The row's main control, usually a link to the part. */
export function PartRowButton({
  active = false,
  className,
  ...props
}: ComponentProps<typeof Button> & { active?: boolean }) {
  return (
    <Button
      variant={active ? 'secondary' : 'ghost'}
      size='sm'
      asChild
      className={cn('min-w-0 flex-1 cursor-pointer justify-start', className)}
      {...props}
    />
  );
}

/** The row's label when the part has nothing to open yet. */
export function PartRowLabel({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'flex min-h-8 min-w-0 flex-1 items-center gap-2 px-3 py-1 text-sm',
        className,
      )}
      {...props}
    />
  );
}

/** Stacks the name above its status, so a status never clips the name. */
export function PartRowText({ className, ...props }: ComponentProps<'span'>) {
  return <span className={cn('flex min-w-0 flex-col', className)} {...props} />;
}

export function PartRowName({ className, ...props }: ComponentProps<'span'>) {
  return <span className={cn('truncate', className)} {...props} />;
}

export function PartRowBadge({ className, ...props }: ComponentProps<'span'>) {
  return (
    <span
      className={cn(
        'text-[10px] leading-tight text-muted-foreground',
        className,
      )}
      {...props}
    />
  );
}

/** The row's actions menu; its items are the children. */
export function PartRowActions({
  children,
  ...props
}: ComponentProps<typeof Button>) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type='button'
          variant='ghost'
          size='icon-xs'
          className='shrink-0 cursor-pointer text-muted-foreground'
          {...props}
        >
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align='end'>{children}</DropdownMenuContent>
    </DropdownMenu>
  );
}

/** What sits beneath the open part, such as its pages. */
export function PartRowContent({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('mt-2 pl-3', className)} {...props} />;
}
