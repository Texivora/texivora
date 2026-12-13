import { useFormatForDisplay } from '@tanstack/react-hotkeys';
import { Kbd } from '@texivora/ui/components/kbd';
import { cn } from '@texivora/ui/lib/utils';
import type { ComponentProps } from 'react';

type Hotkey = Parameters<ReturnType<typeof useFormatForDisplay>>[0];

/** A hotkey as keycaps, formatted for the person's platform and layout. */
export function Shortcut({
  hotkey,
  className,
  ...props
}: ComponentProps<'span'> & { hotkey: Hotkey }) {
  const format = useFormatForDisplay();
  const parts = format(hotkey, { parts: true });
  const keys = Array.isArray(parts) ? parts.flat() : [parts];

  return (
    <span
      className={cn('ml-2 inline-flex items-center gap-1', className)}
      {...props}
    >
      {keys.map((key, index) => (
        <Kbd key={`${key}-${index}`}>{key}</Kbd>
      ))}
    </span>
  );
}
