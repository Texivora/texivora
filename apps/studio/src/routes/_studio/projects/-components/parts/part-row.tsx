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
