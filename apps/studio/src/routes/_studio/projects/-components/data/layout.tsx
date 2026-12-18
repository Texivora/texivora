import { Sidebar, SidebarProvider } from '@texivora/ui/components/sidebar';
import { cn } from '@texivora/ui/lib/utils';
import type { ComponentProps, CSSProperties } from 'react';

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
    <SidebarProvider
      keyboardShortcut={false}
      className='min-h-0 overflow-hidden'
      style={{ '--sidebar-width': '14rem' } as CSSProperties}
    >
      <Sidebar collapsible='none' className='min-h-0 border-r bg-background'>
        <nav
          className={cn('flex min-h-0 flex-1 flex-col', className)}
          {...props}
        />
      </Sidebar>
    </SidebarProvider>
  );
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

/**
 * The search and actions above a collection's items. It is as tall as the
 * open item's header beside it, so their borders meet in one line.
 */
export function ItemsToolbar({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'flex min-h-14 shrink-0 flex-wrap items-center gap-2 border-b px-4 py-2',
        className,
      )}
      {...props}
    />
  );
}

/** The items and, beside them, the open item. */
export function CollectionBody({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('flex min-h-0 flex-1', className)} {...props} />;
}

/** The toolbar, table and pagination, taking the room the panel leaves. */
export function ItemsArea({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div className={cn('flex min-w-0 flex-1 flex-col', className)} {...props} />
  );
}

/**
 * The page controls below a collection's items. Its text stays on one line,
 * so it is as tall as the open item's footer beside it; children hide labels
 * with `@lg/items-footer:` when it is narrow.
 */
export function ItemsFooter({ className, ...props }: ComponentProps<'footer'>) {
  return (
    <footer
      // The feedback button keeps clear of it.
      data-slot='items-pagination'
      className={cn(
        '@container/items-footer flex min-h-14 shrink-0 items-center gap-4 border-t px-4 py-2 text-sm whitespace-nowrap text-muted-foreground',
        className,
      )}
      {...props}
    />
  );
}

/** The open item, docked beside the table. */
export function ItemPanelFrame({
  className,
  ...props
}: ComponentProps<'aside'>) {
  return (
    <aside
      className={cn(
        'flex w-[26rem] max-w-[45%] shrink-0 flex-col border-l bg-background',
        className,
      )}
      {...props}
    />
  );
}

/**
 * The open item's name, status and actions. Its two lines fit the toolbar's
 * height, so their borders meet in one line.
 */
export function ItemPanelHeader({
  className,
  ...props
}: ComponentProps<'header'>) {
  return (
    <header
      className={cn(
        'flex min-h-14 shrink-0 items-center gap-2 border-b px-4 py-1.5',
        className,
      )}
      {...props}
    />
  );
}

export function ItemPanelTitle({ className, ...props }: ComponentProps<'h3'>) {
  return (
    <h3
      className={cn('truncate text-sm font-semibold', className)}
      {...props}
    />
  );
}

export function ItemPanelDescription({
  className,
  ...props
}: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'flex min-w-0 items-center gap-2 text-xs text-muted-foreground',
        className,
      )}
      {...props}
    />
  );
}

export function ItemPanelBody({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn('min-h-0 flex-1 space-y-4 overflow-y-auto p-4', className)}
      {...props}
    />
  );
}

/** The open item's save actions, as tall as the page controls beside it. */
export function ItemPanelFooter({
  className,
  ...props
}: ComponentProps<'footer'>) {
  return (
    <footer
      className={cn(
        'flex min-h-14 shrink-0 flex-wrap items-center justify-end gap-2 border-t px-4 py-2',
        className,
      )}
      {...props}
    />
  );
}
