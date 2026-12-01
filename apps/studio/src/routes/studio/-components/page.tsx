import type { ComponentProps } from 'react';

import { Page } from '@management-platform/ui/components/page';

import { cn } from '@management-platform/ui/lib/utils';

export function StudioPage({ className, ...props }: ComponentProps<typeof Page>) {
  return <Page className={cn('m-0 min-w-0 max-w-none p-0 md:p-0', className)} {...props} />;
}
