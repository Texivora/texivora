import type { ComponentProps } from 'react';

import { PageHeader } from '@management-platform/ui/components/page';

import { SidebarTrigger } from '@management-platform/ui/components/sidebar';

import { cn } from '@management-platform/ui/lib/utils';

export function StudioPageHeader({ className, children, ...props }: ComponentProps<typeof PageHeader>) {
  return (
    <PageHeader
      className={cn(
        'mb-0 min-h-16 flex-nowrap items-center justify-start gap-3 border-b border-border/50 px-6 py-3 [&_[data-slot=page-heading]]:flex-1 [&_[data-slot=page-heading]]:space-y-0 [&_[data-slot=page-title]]:truncate [&_[data-slot=page-title]]:text-base [&_[data-slot=page-description]]:sr-only',
        className,
      )}
      {...props}
    >
      <SidebarTrigger className="shrink-0 rounded-lg" />
      {children}
    </PageHeader>
  );
}
