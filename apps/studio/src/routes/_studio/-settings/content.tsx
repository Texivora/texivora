import { cn } from '@texivora/ui/lib/utils';
import type { ComponentProps } from 'react';

export function SettingsContent({
  className,
  ...props
}: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'min-h-0 flex-1 overflow-y-auto overscroll-contain',
        className,
      )}
      {...props}
    />
  );
}
