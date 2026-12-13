'use client';

import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from '@texivora/ui/components/popover';
import { cn } from '@texivora/ui/lib/utils';
import { type ComponentProps, createContext, use, useState } from 'react';

/** Space between an open picker and the panel it sits beside. */
const gap = 8;

type ColorInputContextValue = {
  beside?:
    | ((trigger: HTMLElement) => HTMLElement | null | undefined)
    | undefined;
  offset: number;
  setOffset: (offset: number) => void;
};

const ColorInputContext = createContext<ColorInputContextValue>({
  offset: gap,
  setOffset: () => {},
});

/**
 * A color field whose trigger opens a picker, such as Color Picker 01. With
 * `beside`, the picker opens just left of that element, such as the inspector
 * it is in, instead of over it.
 */
export function ColorInput({
  beside,
  ...props
}: ComponentProps<typeof Popover> & {
  beside?: (trigger: HTMLElement) => HTMLElement | null | undefined;
}) {
  const [offset, setOffset] = useState(gap);

  return (
    <ColorInputContext value={{ beside, offset, setOffset }}>
      <Popover {...props} />
    </ColorInputContext>
  );
}

/** The button that opens the picker. Put a swatch and the value inside it. */
export function ColorInputTrigger({
  type = 'button',
  className,
  onPointerDown,
  ...props
}: ComponentProps<'button'>) {
  const { beside, setOffset } = use(ColorInputContext);

  return (
    <PopoverTrigger asChild>
      <button
        type={type}
        className={cn(
          'flex h-8 w-full min-w-0 cursor-pointer items-center gap-2 rounded-md bg-muted/60 px-2 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring',
          className,
        )}
        onPointerDown={(event) => {
          const panel = beside?.(event.currentTarget);

          if (panel) {
            setOffset(
              event.currentTarget.getBoundingClientRect().left -
                panel.getBoundingClientRect().left +
                gap,
            );
          }

          onPointerDown?.(event);
        }}
        {...props}
      />
    </PopoverTrigger>
  );
}

/** A small square showing the color. Set it with a background style. */
export function ColorInputSwatch({
  'aria-hidden': hidden = true,
  className,
  ...props
}: ComponentProps<'span'>) {
  return (
    <span
      aria-hidden={hidden}
      className={cn('size-4 shrink-0 rounded-sm border', className)}
      {...props}
    />
  );
}

/** The color's value as text. */
export function ColorInputValue({
  className,
  ...props
}: ComponentProps<'span'>) {
  return (
    <span
      className={cn('truncate font-mono uppercase', className)}
      {...props}
    />
  );
}

/** The picker's popover, beside the panel given to `ColorInput`. */
export function ColorInputContent({
  side = 'left',
  align = 'start',
  sideOffset,
  collisionPadding = gap,
  className,
  ...props
}: ComponentProps<typeof PopoverContent>) {
  const { beside, offset } = use(ColorInputContext);

  return (
    <PopoverContent
      side={side}
      align={align}
      sideOffset={sideOffset ?? (beside ? offset : gap)}
      collisionPadding={collisionPadding}
      className={cn('w-72', className)}
      {...props}
    />
  );
}

/** Names the picker for assistive technology. */
export function ColorInputTitle({
  className,
  ...props
}: ComponentProps<typeof PopoverTitle>) {
  return <PopoverTitle className={cn('sr-only', className)} {...props} />;
}
