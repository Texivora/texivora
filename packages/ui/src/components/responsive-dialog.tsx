'use client';

import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@texivora/ui/components/dialog';
import {
  Drawer,
  DrawerClose,
  DrawerContent,
  DrawerDescription,
  DrawerFooter,
  DrawerHeader,
  DrawerTitle,
  DrawerTrigger,
} from '@texivora/ui/components/drawer';
import { useIsMobile } from '@texivora/ui/hooks/use-mobile';
import { cn } from '@texivora/ui/lib/utils';
import * as React from 'react';

/** Classes for each container `ResponsiveDialogContent` can render. */
export type ResponsiveDialogClassName = {
  dialog?: string;
  drawer?: string;
};

export function ResponsiveDialogTrigger(
  props: React.ComponentPropsWithRef<typeof DialogTrigger>,
) {
  const isMobile = useIsMobile();

  if (isMobile) {
    return <DrawerTrigger {...props} />;
  }

  return <DialogTrigger {...props} />;
}

/**
 * `className` styles the dialog and the drawer separately. `showCloseButton`
 * only applies to the dialog; the drawer has none. Both lay out as a column
 * capped to the screen, so a `ResponsiveDialogBody` scrolls while the header
 * and footer stay put.
 */
export function ResponsiveDialogContent({
  className,
  showCloseButton,
  ...props
}: Omit<React.ComponentPropsWithRef<typeof DialogContent>, 'className'> & {
  className?: ResponsiveDialogClassName;
}) {
  const isMobile = useIsMobile();

  if (isMobile) {
    return <DrawerContent className={cn(className?.drawer)} {...props} />;
  }

  return (
    <DialogContent
      className={cn(
        'flex max-h-[calc(100dvh-2rem)] flex-col',
        className?.dialog,
      )}
      showCloseButton={showCloseButton}
      {...props}
    />
  );
}

export function ResponsiveDialogHeader(
  props: React.ComponentPropsWithRef<typeof DialogHeader>,
) {
  const isMobile = useIsMobile();

  if (isMobile) {
    return <DrawerHeader {...props} />;
  }

  return <DialogHeader {...props} />;
}

export function ResponsiveDialogTitle(
  props: React.ComponentPropsWithRef<typeof DialogTitle>,
) {
  const isMobile = useIsMobile();

  if (isMobile) {
    return <DrawerTitle {...props} />;
  }

  return <DialogTitle {...props} />;
}

export function ResponsiveDialogDescription(
  props: React.ComponentPropsWithRef<typeof DialogDescription>,
) {
  const isMobile = useIsMobile();

  if (isMobile) {
    return <DrawerDescription {...props} />;
  }

  return <DialogDescription {...props} />;
}

/** The scrolling part between the header and footer. */
export function ResponsiveDialogBody({
  className,
  ...props
}: React.ComponentPropsWithRef<'div'>) {
  const isMobile = useIsMobile();

  return (
    <div
      data-slot='responsive-dialog-body'
      className={cn(
        // `relative` keeps the hidden inputs of selects and switches in here.
        // Without it they make the dialog itself scroll too.
        'relative min-h-0 flex-1 overflow-y-auto',
        // The drawer has no padding of its own; the dialog's content padding
        // moves inside the scroll area so focus rings aren't clipped.
        isMobile ? 'px-4' : '-mx-6 px-6',
        className,
      )}
      {...props}
    />
  );
}

export function ResponsiveDialogClose(
  props: React.ComponentPropsWithRef<typeof DialogClose>,
) {
  const isMobile = useIsMobile();

  if (isMobile) {
    return <DrawerClose {...props} />;
  }

  return <DialogClose {...props} />;
}

/**
 * Actions are written cancel-first. The dialog shows them as a right-aligned
 * row; the drawer stacks them full width with the primary action on top,
 * like the dialog does on small screens.
 */
export function ResponsiveDialogFooter({
  className,
  ...props
}: React.ComponentPropsWithRef<typeof DialogFooter>) {
  const isMobile = useIsMobile();

  if (isMobile) {
    return (
      <DrawerFooter
        className={cn('flex-col-reverse border-t', className)}
        {...props}
      />
    );
  }

  return <DialogFooter className={className} {...props} />;
}

/** A dialog on desktop and a drawer on mobile; controlled when `open` is passed. */
export function ResponsiveDialog({
  onOpenChange,
  open: controlledOpen,
  defaultOpen = false,
  modal = true,
  ...props
}: React.ComponentPropsWithRef<typeof Dialog>) {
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
    <Dialog
      open={open}
      onOpenChange={handleOpenChange}
      modal={modal}
      {...props}
    />
  );
}
