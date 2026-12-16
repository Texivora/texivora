'use client';

import {
  keepOpenOnEscape,
  keepOpenOnPress,
} from '@texivora/ui/lib/keep-dialog-open';
import { cn } from '@texivora/ui/lib/utils';
import { Popover as PopoverPrimitive } from 'radix-ui';
import * as React from 'react';

const TitleIdContext = React.createContext<string | undefined>(undefined);

function Popover(props: React.ComponentProps<typeof PopoverPrimitive.Root>) {
  const titleId = React.useId();

  return (
    <TitleIdContext value={titleId}>
      <PopoverPrimitive.Root data-slot='popover' {...props} />
    </TitleIdContext>
  );
}

function PopoverTrigger(
  props: React.ComponentProps<typeof PopoverPrimitive.Trigger>,
) {
  return <PopoverPrimitive.Trigger data-slot='popover-trigger' {...props} />;
}

/** Named by its `PopoverTitle`. */
function PopoverContent({
  className,
  align = 'center',
  sideOffset = 4,
  onEscapeKeyDown,
  onPointerDownOutside,
  ...props
}: React.ComponentProps<typeof PopoverPrimitive.Content>) {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Content
        data-slot='popover-content'
        aria-labelledby={React.use(TitleIdContext)}
        align={align}
        sideOffset={sideOffset}
        collisionPadding={16}
        onEscapeKeyDown={(event) => {
          keepOpenOnEscape(event);
          onEscapeKeyDown?.(event);
        }}
        onPointerDownOutside={(event) => {
          keepOpenOnPress(event);
          onPointerDownOutside?.(event);
        }}
        className={cn(
          'z-50 flex max-h-(--radix-popover-content-available-height) w-80 origin-(--radix-popover-content-transform-origin) flex-col gap-4 overflow-y-auto rounded-lg border bg-popover p-4 text-popover-foreground shadow-md outline-none data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95 data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95',
          className,
        )}
        {...props}
      />
    </PopoverPrimitive.Portal>
  );
}

function PopoverHeader({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      data-slot='popover-header'
      className={cn('flex flex-col gap-1', className)}
      {...props}
    />
  );
}

function PopoverTitle({ className, ...props }: React.ComponentProps<'h2'>) {
  return (
    <h2
      data-slot='popover-title'
      id={React.use(TitleIdContext)}
      className={cn('text-sm font-semibold', className)}
      {...props}
    />
  );
}

/** Places the popover by an element that does not open it. */
function PopoverAnchor(
  props: React.ComponentProps<typeof PopoverPrimitive.Anchor>,
) {
  return <PopoverPrimitive.Anchor data-slot='popover-anchor' {...props} />;
}

function PopoverClose(
  props: React.ComponentProps<typeof PopoverPrimitive.Close>,
) {
  return <PopoverPrimitive.Close data-slot='popover-close' {...props} />;
}

export {
  Popover,
  PopoverAnchor,
  PopoverClose,
  PopoverContent,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
};
