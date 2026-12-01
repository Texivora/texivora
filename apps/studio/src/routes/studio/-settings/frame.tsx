import type { ComponentProps } from 'react';
import { cn } from '@texivora/ui/lib/utils';

export function SettingsFrame({ className, ...props }: ComponentProps<'section'>) {
  return <section className={cn('flex min-h-0 min-w-0 flex-1 flex-col', className)} {...props} />;
}
