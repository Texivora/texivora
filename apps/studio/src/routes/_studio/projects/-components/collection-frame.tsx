import { cn } from '@texivora/ui/lib/utils';
import type { ComponentProps } from 'react';

/** A collection or a query on the Data screen: a header above its content. */
export function CollectionView({
  className,
  ...props
}: ComponentProps<'section'>) {
  return (
    <section
      className={cn('flex min-h-0 flex-col overflow-hidden', className)}
      {...props}
    />
  );
}

export function CollectionHeader({
  className,
  ...props
}: ComponentProps<'header'>) {
  return (
    <header
      className={cn(
        'flex flex-wrap items-center gap-2 border-b px-4 py-3',
        className,
      )}
      {...props}
    />
  );
}

export function CollectionTitle({ className, ...props }: ComponentProps<'h2'>) {
  return (
    <h2
      className={cn('min-w-0 truncate text-sm font-semibold', className)}
      {...props}
    />
  );
}

export function CollectionAddress({
  className,
  ...props
}: ComponentProps<'span'>) {
  return (
    <span
      className={cn('font-mono text-xs text-muted-foreground', className)}
      {...props}
    />
  );
}

export function CollectionActions({
  className,
  ...props
}: ComponentProps<'div'>) {
  return (
    <div
      className={cn('ml-auto flex items-center gap-2', className)}
      {...props}
    />
  );
}
