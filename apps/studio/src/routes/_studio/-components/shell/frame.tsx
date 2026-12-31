import type { ReactNode } from 'react';
import { NotificationsProvider } from '../../-hooks/notifications';
import { ProjectPreviewProvider } from '../navigation/preview';
import { StudioPlugins } from '../plugins/studio-plugins';
import { StudioTabsProvider } from '../tabs/state';
import { Notices } from './notices';
import { StudioScreen } from './screen';

export function StudioFrame({ children }: { children: ReactNode }) {
  return (
    <ProjectPreviewProvider>
      <StudioTabsProvider>
        <NotificationsProvider>
          <StudioPlugins>
            <Notices />
            <StudioScreen>{children}</StudioScreen>
          </StudioPlugins>
        </NotificationsProvider>
      </StudioTabsProvider>
    </ProjectPreviewProvider>
  );
}
