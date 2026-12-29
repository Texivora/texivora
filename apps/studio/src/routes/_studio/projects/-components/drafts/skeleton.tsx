import { Checkbox } from '@texivora/ui/components/checkbox';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { useListedDraft } from '../../-hooks/app-edits';
import { leaveOutHint } from '../../-utils/app-drafts';
import { ProjectPaneSkeleton } from '../pane-skeleton';
import { SitePreviewSkeleton } from '../site-preview';
import {
  EditBar,
  EditGroup,
  EditItem,
  EditsLayout,
  EditsList,
} from './edits/layout';
import { DraftArea, DraftSite } from './layout';

/** The app of a draft while it loads. */
export function DraftPreviewSkeleton() {
  // The list of drafts mostly knows its pages already.
  const pages = useListedDraft().data?.pages ?? [];

  return (
    <DraftArea>
      <EditsLayout>
        <EditsList>
          <EditGroup title='Pages' description={leaveOutHint(pages)}>
            {pages.length === 0 && (
              <EditItem>
                <EditBar>
                  <Checkbox checked disabled aria-hidden='true' />
                  <Skeleton className='h-4 w-24' />
                </EditBar>
              </EditItem>
            )}
            {pages.map(({ id, name }) => (
              <EditItem key={id}>
                <EditBar>
                  <Checkbox checked disabled aria-hidden='true' />
                  <span className='min-w-0 flex-1 truncate font-medium'>
                    {name}
                  </span>
                </EditBar>
              </EditItem>
            ))}
          </EditGroup>
        </EditsList>
        <DraftSite className='max-md:h-[70dvh] max-md:shrink-0'>
          <SitePreviewSkeleton />
        </DraftSite>
      </EditsLayout>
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
