import { ProjectPaneSkeleton } from '../pane-skeleton';
import { SitePreviewSkeleton } from '../site-preview';
import { DraftArea, DraftSite } from './layout';

/** The app of a draft while it loads. */
export function DraftPreviewSkeleton() {
  return (
    <DraftArea>
      <DraftSite>
        <SitePreviewSkeleton />
      </DraftSite>
    </DraftArea>
  );
}

/** The whole screen of a draft while it loads. */
export function DraftSkeleton() {
  return (
    <ProjectPaneSkeleton label='the draft'>
      <DraftPreviewSkeleton />
    </ProjectPaneSkeleton>
  );
}
