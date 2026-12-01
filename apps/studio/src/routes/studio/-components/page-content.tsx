import type { ComponentProps } from 'react';

import { PageContent } from '@management-platform/ui/components/page';

import { cn } from '@management-platform/ui/lib/utils';

export function StudioPageContent({ className, ...props }: ComponentProps<typeof PageContent>) {
  return <PageContent className={cn('m-0 w-full min-w-0 p-6', className)} {...props} />;
}
