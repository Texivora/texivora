'use client';

import { ColorPicker01 } from '@texivora/ui/components/color-picker/color-picker-01';
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from '@texivora/ui/components/popover';
import { cn } from '@texivora/ui/lib/utils';
import { useState } from 'react';

/** Space between an open picker and the panel it sits beside. */
const gap = 8;

/**
 * A color swatch and its hex value that open Color Picker 01. With `beside`,
 * the picker opens just left of that element, such as the inspector it is
 * in, instead of over it.
 */
export function ColorInput({
  label,
  value,
  onChange,
  beside,
  className,
}: {
  /** Names the color for assistive technology and titles the picker. */
  label: string;
  /** A hex color, or `transparent` for none. */
  value: string;
  onChange: (hex: string) => void;
  beside?: (trigger: HTMLElement) => HTMLElement | null | undefined;
  className?: string;
}) {
  const [offset, setOffset] = useState(gap);
  const none = value === 'transparent';

  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type='button'
          aria-label={label}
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
          }}
        >
          <span
            aria-hidden='true'
            className='size-4 shrink-0 rounded-sm border'
            style={{ background: none ? undefined : value }}
          />
          <span className='truncate font-mono uppercase'>
            {none ? 'None' : value}
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent
        side='left'
        align='start'
        sideOffset={beside ? offset : gap}
        collisionPadding={gap}
        className='w-72'
      >
        <PopoverTitle className='sr-only'>{label}</PopoverTitle>
        <ColorPicker01 value={none ? '#ffffff' : value} onChange={onChange} />
      </PopoverContent>
    </Popover>
  );
}
