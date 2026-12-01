import { Page } from '@texivora/ui/components/page';
import { cn } from '@texivora/ui/lib/utils';
import type { ComponentProps } from 'react';

export function StudioPage({
  className,
  ...props
}: ComponentProps<typeof Page>) {
  return (
    <Page
      className={cn('m-0 min-w-0 max-w-none p-0 md:p-0', className)}
      {...props}
    />
  );
}
