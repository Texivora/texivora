import type { ComponentProps } from 'react';
import { cn } from '@texivora/ui/lib/utils';

export function SettingsHeader({ className, ...props }: ComponentProps<'header'>) {
  return <header className={cn('flex h-16 shrink-0 items-center border-b px-5 pr-12 md:px-8 md:pr-14', className)} {...props} />;
}
