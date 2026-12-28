import type { ReactNode } from 'react';
import { ScreenHeaderLoading } from './header-loading';
import { ProjectPane, ProjectPaneContent } from './pane';

/** A whole screen while it loads, around the shape of its content. */
export function ProjectPaneSkeleton({
  label,
  children,
}: {
  /** What is loading, for people who cannot see it. */
  label: string;
  children: ReactNode;
}) {
  return (
    <ProjectPane>
      <ScreenHeaderLoading />
      <ProjectPaneContent role='status' aria-label={`Loading ${label}`}>
        {children}
      </ProjectPaneContent>
    </ProjectPane>
  );
}
