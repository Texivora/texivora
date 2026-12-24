import { cn } from '@texivora/ui/lib/utils';
import type { ComponentProps } from 'react';

/** The controls under the canvas; only the active step's panel shows. */
export function Dock({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'grid grid-cols-[minmax(0,1fr)] border-t bg-card *:[grid-area:1/1]',
        className,
      )}
      {...props}
    />
  );
}

export function DockPanel({
  active,
  className,
  ...props
}: ComponentProps<'div'> & { active: boolean }) {
  return (
    <div
      inert={!active}
      className={cn(
        'flex items-center justify-center gap-3 p-3 transition-[opacity,translate] duration-300 motion-reduce:transition-none',
        !active && 'translate-y-2 opacity-0',
        className,
      )}
      {...props}
    />
  );
}
