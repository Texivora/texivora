import { cn } from '@texivora/ui/lib/utils';
import type { ComponentProps } from 'react';

/** Collections on the left, the chosen collection's items beside them. */
export function DataLayout({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'grid min-h-0 flex-1 grid-cols-[14rem_minmax(0,1fr)] overflow-hidden',
        className,
      )}
      {...props}
    />
  );
}

export function CollectionNav({ className, ...props }: ComponentProps<'nav'>) {
  return (
    <nav
      className={cn(
        'flex min-h-0 flex-col gap-1 overflow-auto border-r p-3',
        className,
      )}
      {...props}
    />
  );
}

export function CollectionNavList({
  className,
  ...props
}: ComponentProps<'ul'>) {
  return <ul className={cn('flex flex-col gap-0.5', className)} {...props} />;
}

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

export function ItemList({ className, ...props }: ComponentProps<'ul'>) {
  return (
    <ul
      className={cn('min-h-0 flex-1 divide-y overflow-auto', className)}
      {...props}
    />
  );
}

export function ItemRow({ className, ...props }: ComponentProps<'li'>) {
  return (
    <li
      className={cn(
        'flex items-center gap-3 px-4 py-2 text-sm hover:bg-accent/50',
        className,
      )}
      {...props}
    />
  );
}

export function ItemRowTitle({ className, ...props }: ComponentProps<'span'>) {
  return (
    <span
      className={cn('min-w-0 flex-1 truncate font-medium', className)}
      {...props}
    />
  );
}

export function ItemRowMeta({ className, ...props }: ComponentProps<'span'>) {
  return (
    <span
      className={cn('shrink-0 text-xs text-muted-foreground', className)}
      {...props}
    />
  );
}
