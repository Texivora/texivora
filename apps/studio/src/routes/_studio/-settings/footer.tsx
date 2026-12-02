import { cn } from '@texivora/ui/lib/utils';
import type { ComponentProps } from 'react';

export function SettingsFooter({
  className,
  ...props
}: ComponentProps<'footer'>) {
  return (
    <footer
      data-slot='settings-footer'
      className={cn(
        'flex h-20 shrink-0 items-center justify-end gap-3 border-t bg-background px-5 py-4 md:px-8',
        className,
      )}
      {...props}
    />
  );
}
