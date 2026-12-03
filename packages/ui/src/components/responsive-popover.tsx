'use client';

import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from '@texivora/ui/components/drawer';
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from '@texivora/ui/components/popover';
import { useIsMobile } from '@texivora/ui/hooks/use-mobile';
import { cn } from '@texivora/ui/lib/utils';
import * as React from 'react';

/** Classes for each container `ResponsivePopoverContent` can render. */
export type ResponsivePopoverClassName = {
  popover?: string;
  drawer?: string;
};

export function ResponsivePopoverTrigger(
  props: React.ComponentPropsWithRef<typeof PopoverTrigger>,
) {
  const isMobile = useIsMobile();

  if (isMobile) {
    return <DrawerTrigger {...props} />;
  }

  return <PopoverTrigger {...props} />;
}

/**
 * `className` styles the popover and the drawer separately. `align`, `side`
 * and `sideOffset` only apply to the popover.
 */
export function ResponsivePopoverContent({
  className,
  align,
  side,
  sideOffset,
  ...props
}: Pick<
  React.ComponentProps<typeof PopoverContent>,
  'align' | 'side' | 'sideOffset'
> &
  Omit<React.ComponentProps<'div'>, 'className'> & {
    className?: ResponsivePopoverClassName;
  }) {
  const isMobile = useIsMobile();

  if (isMobile) {
    return (
      <DrawerContent
        aria-describedby={undefined}
        className={cn(className?.drawer)}
        {...props}
      />
    );
  }

  return (
    <PopoverContent
      align={align}
      side={side}
      sideOffset={sideOffset}
      className={cn(className?.popover)}
      {...props}
    />
  );
}

export function ResponsivePopoverHeader(
  props: React.ComponentPropsWithRef<typeof PopoverHeader>,
) {
  const isMobile = useIsMobile();

  if (isMobile) {
    return <DrawerHeader {...props} />;
  }

  return <PopoverHeader {...props} />;
}

export function ResponsivePopoverTitle(
  props: React.ComponentPropsWithRef<typeof PopoverTitle>,
) {
  const isMobile = useIsMobile();

  if (isMobile) {
    return <DrawerTitle {...props} />;
  }

  return <PopoverTitle {...props} />;
}

/** The part below the header. It scrolls inside the drawer. */
export function ResponsivePopoverBody({
  className,
  ...props
}: React.ComponentPropsWithRef<'div'>) {
  const isMobile = useIsMobile();

  return (
    <div
      data-slot='responsive-popover-body'
      className={cn(
        // The popover itself scrolls; the drawer has no padding of its own.
        { 'min-h-0 flex-1 overflow-y-auto px-4 pb-6': isMobile },
        className,
      )}
      {...props}
    />
  );
}

export function ResponsivePopoverClose(
  props: React.ComponentPropsWithRef<typeof PopoverClose>,
) {
  const isMobile = useIsMobile();

  if (isMobile) {
    return <DrawerClose {...props} />;
  }

  return <PopoverClose {...props} />;
}

/** A popover on desktop and a drawer on mobile; controlled when `open` is passed. */
export function ResponsivePopover({
  onOpenChange,
  open: controlledOpen,
  defaultOpen = false,
  modal = true,
  ...props
}: React.ComponentPropsWithRef<typeof Popover>) {
  const [uncontrolledOpen, setUncontrolledOpen] = React.useState(defaultOpen);
  const open = controlledOpen ?? uncontrolledOpen;
  const isMobile = useIsMobile();

  function handleOpenChange(open: boolean) {
    setUncontrolledOpen(open);
    onOpenChange?.(open);
  }

  if (isMobile) {
    return (
      <Drawer
        open={open}
        onOpenChange={handleOpenChange}
        modal={modal}
        {...props}
      />
    );
  }

  return (
    <Popover
      open={open}
      onOpenChange={handleOpenChange}
      modal={modal}
      {...props}
    />
  );
}
