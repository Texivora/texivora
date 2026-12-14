import { Button } from '@texivora/ui/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@texivora/ui/components/dropdown-menu';
import { cn } from '@texivora/ui/lib/utils';
import { Diamond } from 'lucide-react';
import type { ComponentProps } from 'react';

/** Binds a field to one of the theme's tokens. */
export const TokenMenu = DropdownMenu;

/**
 * A field with its token button inside, at its end. The field's first child
 * leaves room for the button.
 */
export function TokenInput({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'relative flex min-w-0 flex-1 [&>:first-child]:pr-8',
        className,
      )}
      {...props}
    />
  );
}

/** The token button inside a field; the field's own value stays editable. */
export function TokenMenuTrigger({
  type = 'button',
  variant = 'ghost',
  size = 'icon-xs',
  className,
  children = <Diamond className='size-3.5' />,
  ...props
}: ComponentProps<typeof Button>) {
  return (
    <DropdownMenuTrigger asChild>
      <Button
        type={type}
        variant={variant}
        size={size}
        className={cn(
          'absolute top-1 right-1 cursor-pointer text-muted-foreground hover:text-foreground aria-expanded:text-foreground',
          className,
        )}
        {...props}
      >
        {children}
      </Button>
    </DropdownMenuTrigger>
  );
}

export function TokenMenuContent({
  align = 'end',
  className,
  ...props
}: ComponentProps<typeof DropdownMenuContent>) {
  return (
    <DropdownMenuContent
      align={align}
      className={cn('z-100 max-h-80 min-w-48 overflow-y-auto', className)}
      {...props}
    />
  );
}

export const TokenMenuLabel = DropdownMenuLabel;
export const TokenMenuSeparator = DropdownMenuSeparator;

export function TokenMenuItem({
  className,
  ...props
}: ComponentProps<typeof DropdownMenuItem>) {
  return (
    <DropdownMenuItem
      className={cn('cursor-pointer gap-2 text-xs', className)}
      {...props}
    />
  );
}

/**
 * A token's value beside its name. The name alone names the item for
 * assistive technology.
 */
export function TokenMenuValue({
  'aria-hidden': hidden = true,
  className,
  ...props
}: ComponentProps<'span'>) {
  return (
    <span
      aria-hidden={hidden}
      className={cn('ml-auto tabular-nums text-muted-foreground', className)}
      {...props}
    />
  );
}

export function TokenSwatch({ className, ...props }: ComponentProps<'span'>) {
  return (
    <span
      aria-hidden
      className={cn('size-3.5 shrink-0 rounded-sm border', className)}
      {...props}
    />
  );
}

/** A field bound to a token: the token's name in place of a value. */
export function BoundToken({ className, ...props }: ComponentProps<'span'>) {
  return (
    <span
      className={cn(
        'flex h-8 min-w-0 flex-1 items-center gap-2 rounded-md bg-muted/60 px-2 text-xs',
        'data-[missing]:bg-destructive/10 data-[missing]:text-destructive',
        className,
      )}
      {...props}
    />
  );
}

export function BoundTokenName({
  className,
  ...props
}: ComponentProps<'span'>) {
  return (
    <span
      className={cn('min-w-0 truncate font-medium', className)}
      {...props}
    />
  );
}
