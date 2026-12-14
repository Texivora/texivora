import { Button } from '@texivora/ui/components/button';
import { cn } from '@texivora/ui/lib/utils';
import type { ComponentProps } from 'react';

/** One kind of token: a heading, its tokens and a way to add one. */
export function TokenSection({
  className,
  ...props
}: ComponentProps<'section'>) {
  return <section className={cn('space-y-2', className)} {...props} />;
}

export function TokenSectionHeader({
  className,
  ...props
}: ComponentProps<'div'>) {
  return (
    <div
      className={cn('flex items-center justify-between gap-2', className)}
      {...props}
    />
  );
}

export function TokenSectionTitle({
  className,
  ...props
}: ComponentProps<'h2'>) {
  return <h2 className={cn('text-sm font-semibold', className)} {...props} />;
}

export function TokenList({ className, ...props }: ComponentProps<'ul'>) {
  return (
    <ul className={cn('divide-y rounded-md border', className)} {...props} />
  );
}

/** A token's fields on one line, wrapping in narrow panes. */
export function TokenRow({ className, ...props }: ComponentProps<'li'>) {
  return (
    <li
      className={cn('flex flex-wrap items-center gap-2 p-2', className)}
      {...props}
    />
  );
}

export function TokenActions({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn('ml-auto flex shrink-0 items-center', className)}
      {...props}
    />
  );
}

/** A small icon button for moving or deleting a token. */
export function TokenAction({
  type = 'button',
  variant = 'ghost',
  size = 'icon-sm',
  className,
  ...props
}: ComponentProps<typeof Button>) {
  return (
    <Button
      type={type}
      variant={variant}
      size={size}
      className={cn('cursor-pointer', className)}
      {...props}
    />
  );
}
