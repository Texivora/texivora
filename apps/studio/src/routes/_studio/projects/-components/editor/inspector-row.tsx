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
      <span className='shrink-0 text-muted-foreground'>{label}</span>
      <div className='flex w-36 min-w-0 items-center justify-end gap-1'>
        {children}
      </div>
    </div>
  );
}
