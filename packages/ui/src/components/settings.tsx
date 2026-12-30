import { cn } from '@texivora/ui/lib/utils';
import type { ComponentProps } from 'react';

function SettingsSection({ className, ...props }: ComponentProps<'section'>) {
  return (
    <section
      data-slot='settings-section'
      className={cn('space-y-4', className)}
      {...props}
    />
  );
}

function SettingsTitle({ className, ...props }: ComponentProps<'h3'>) {
  return (
    <h3
      data-slot='settings-title'
      className={cn('px-4 text-base font-semibold', className)}
      {...props}
    />
  );
}

function SettingsGroup({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      data-slot='settings-group'
      className={cn(
        'divide-y overflow-hidden rounded-xl border bg-card/30',
        className,
      )}
      {...props}
    />
  );
}

export { SettingsGroup, SettingsSection, SettingsTitle };
