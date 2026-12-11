import { cn } from '@texivora/ui/lib/utils';
import type { ReactNode } from 'react';

/**
 * One line of the inspector: its label on the left and its control on the
 * right, spaced apart. Controls name themselves for assistive technology, so
 * the label here is visual.
 */
export function InspectorRow({
  label,
  children,
  className,
}: {
  label: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'flex min-h-8 items-center justify-between gap-3 text-xs',
        className,
      )}
    >
      <span className='w-24 shrink-0 truncate text-muted-foreground'>
        {label}
      </span>
      <div className='flex min-w-0 flex-1 items-center justify-end gap-1'>
        {children}
      </div>
    </div>
  );
}
