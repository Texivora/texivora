import type { ReactNode } from 'react';
import { ProjectPreviewProvider } from '../navigation/preview';
import { StudioPlugins } from '../plugins/studio-plugins';
import { StudioTabsProvider } from '../tabs/state';
import { StudioScreen } from './screen';

export function StudioFrame({ children }: { children: ReactNode }) {
  return (
    <ProjectPreviewProvider>
      <StudioTabsProvider>
        <StudioPlugins>
          <StudioScreen>{children}</StudioScreen>
        </StudioPlugins>
      </StudioTabsProvider>
    </ProjectPreviewProvider>
  );
}
