import { Button } from '@texivora/ui/components/button';
import { cn } from '@texivora/ui/lib/utils';
import type { ComponentProps } from 'react';

/** An icon button for editor toolbars; every default can be overridden. */
export function ToolButton({
  type = 'button',
  variant = 'ghost',
  size = 'icon-xs',
  className,
  ...props
}: ComponentProps<typeof Button>) {
  return (
    <Button
      type={type}
      variant={variant}
      size={size}
      className={cn('cursor-pointer', className)}
      {...props}
    />
  );
}
