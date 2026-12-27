import { cn } from '@texivora/ui/lib/utils';
import { motion } from 'motion/react';
import type { ComponentProps } from 'react';
import { usePluginPanelOpen } from '../-hooks/project-plugins';

/*
 * What the Plugins screen is laid out with, both once it is there and while
 * it loads, so that nothing moves in between.
 */

/** The plugins, with the open one over or beside them. */
export function PluginsArea({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        '@container/plugins relative min-h-0 flex-1 overflow-hidden',
        className,
      )}
      {...props}
    />
  );
}

/** Scrolls the plugins, in the room that an open one leaves if it is `beside`. */
export function PluginsScroller({
  beside,
  className,
  ...props
}: ComponentProps<typeof motion.div> & { beside: boolean }) {
  return (
    <motion.div
      className={cn(
        // Room for a scrollbar, which the skeleton doesn't have.
        'h-full overflow-x-hidden overflow-y-auto [scrollbar-gutter:stable]',
        beside && 'w-1/4 @max-3xl/plugins:invisible',
        className,
      )}
      {...props}
    />
  );
}

export function PluginsColumn({ className, ...props }: ComponentProps<'div'>) {
  const narrow = usePluginPanelOpen();

  return (
    <div
      className={cn(
        'flex flex-col gap-4 p-4',
        narrow && 'w-[25cqw] gap-3',
        className,
      )}
      {...props}
    />
  );
}

/** Cards in a grid, or rows beside an open plugin. */
export function PluginGrid({ className, ...props }: ComponentProps<'ul'>) {
  const narrow = usePluginPanelOpen();

  return (
    <ul
      className={cn(
        narrow
          ? 'flex flex-col gap-2'
          : 'grid content-start gap-4 @3xl/plugins:grid-cols-2 @6xl/plugins:grid-cols-3',
        className,
      )}
      {...props}
    />
  );
}

/** Where the page of a plugin opens. */
export function PluginPanel({
  className,
  ...props
}: ComponentProps<typeof motion.div>) {
  return (
    <motion.div
      className={cn(
        'absolute inset-y-0 right-0 w-full overflow-y-auto border-l bg-background [scrollbar-gutter:stable] @3xl/plugins:w-3/4',
        className,
      )}
      {...props}
    />
  );
}

export function PluginCardFrame({
  className,
  ...props
}: ComponentProps<typeof motion.li>) {
  const row = usePluginPanelOpen();

  return (
    <motion.li
      // Kept here, so that it is not stretched while the card changes size.
      style={{ borderRadius: 12 }}
      className={cn(
        // The same corners, for until the style above is applied.
        'relative rounded-[12px] border bg-card text-card-foreground',
        row ? 'p-3' : 'p-5 shadow-sm',
        className,
      )}
      {...props}
    />
  );
}

export function PluginCardContent({
  className,
  ...props
}: ComponentProps<typeof motion.div>) {
  return (
    <motion.div className={cn('flex flex-col gap-3', className)} {...props} />
  );
}

export function PluginCardHeader({
  className,
  ...props
}: ComponentProps<'div'>) {
  return (
    <div
      className={cn('flex min-h-8 items-center gap-2', className)}
      {...props}
    />
  );
}

/** The icons on a card, as high without them. */
export function PluginCardIcons({
  className,
  ...props
}: ComponentProps<'div'>) {
  return (
    <div className={cn('flex min-h-5 flex-wrap gap-4', className)} {...props} />
  );
}

/** Icons with their names, on the page of a plugin. */
export function PluginIconGrid({ className, ...props }: ComponentProps<'ul'>) {
  return (
    <ul
      className={cn(
        'grid grid-cols-[repeat(auto-fill,minmax(7rem,1fr))] gap-3',
        className,
      )}
      {...props}
    />
  );
}

export function PluginIconTile({ className, ...props }: ComponentProps<'li'>) {
  return (
    <li
      className={cn(
        'flex flex-col items-center gap-3 rounded-lg border p-4',
        className,
      )}
      {...props}
    />
  );
}
