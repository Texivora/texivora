import { core } from '@texivora/core-plugin';
import {
  componentsOf,
  defineViews,
  HostContent,
} from '@texivora/plugin-sdk-react';
import { SidebarProvider } from '@texivora/ui/components/sidebar';
import type { CSSProperties } from 'react';
import { StudioChrome } from '../../routes/_studio/-components/shell/chrome';
import { useWorkspace } from '../../routes/_studio/-hooks/workspace';
import { studioLayout } from './index';

const Core = componentsOf(core);

function Layout() {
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
      {/* Still Studio's own code, which uses more than this plugin has. */}
      <HostContent>
        <StudioChrome>
          <Core.page />
        </StudioChrome>
      </HostContent>
    </SidebarProvider>
  );
}

export const views = defineViews(studioLayout, { layout: Layout });
