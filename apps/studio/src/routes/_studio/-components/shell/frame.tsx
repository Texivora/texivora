import { SidebarProvider } from '@texivora/ui/components/sidebar';
import type { CSSProperties, ReactNode } from 'react';
import { useWorkspace } from '../../-hooks/workspace';
import { StudioChrome } from './chrome';

export function StudioFrame({ children }: { children: ReactNode }) {
  const { applicationId } = useWorkspace();

  return (
    <SidebarProvider
      keyboardShortcut={!applicationId}
      {...(applicationId ? { open: false } : {})}
      style={
        {
          '--sidebar-width': '21rem',
          '--sidebar-width-icon': '4rem',
        } as CSSProperties
      }
    >
      <StudioChrome>{children}</StudioChrome>
    </SidebarProvider>
  );
}
