import type { CSSProperties, ReactNode } from 'react';

import { SidebarProvider } from '@management-platform/ui/components/sidebar';

import { StudioChrome } from './chrome';

export function StudioFrame({ children }: { children: ReactNode }) {
  return (
    <SidebarProvider style={{ '--sidebar-width': '21rem', '--sidebar-width-icon': '4rem' } as CSSProperties}>
      <StudioChrome>{children}</StudioChrome>
    </SidebarProvider>
  );
}
