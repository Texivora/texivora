import { PageContent } from '@texivora/ui/components/page';
import { cn } from '@texivora/ui/lib/utils';
import type { ComponentProps } from 'react';

export function StudioPageContent({
  className,
  ...props
}: ComponentProps<typeof PageContent>) {
  return (
    <PageContent
      className={cn('m-0 w-full min-w-0 p-6', className)}
      {...props}
    />
  );
}
