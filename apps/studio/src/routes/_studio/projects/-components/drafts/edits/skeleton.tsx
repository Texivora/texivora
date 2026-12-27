import { Checkbox } from '@texivora/ui/components/checkbox';
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@texivora/ui/components/segmented-control';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { useListedDraft } from '../../../-hooks/app-edits';
import { SitePreviewSkeleton } from '../../site-preview';
import { DraftArea, DraftSite } from '../layout';
import {
  EditedPageBadge,
  EditedPageBar,
  EditedPageItem,
  EditedPagePreview,
  EditedPages,
  EditsLayout,
  EditsList,
} from './layout';

/** The review while it loads. The list of drafts knows its pages already. */
export function EditsSkeleton() {
  const { data: listed } = useListedDraft();
  // As the review lists them, with the new ones last.
  const pages = (listed?.pages ?? []).toSorted(
    (one, other) => Number(one.isNew) - Number(other.isNew),
  );

  return (
    <DraftArea role='status' aria-label='Loading the changes'>
      <EditsLayout>
        <EditsList>
          <EditedPages>
            {pages.map(({ id, name, isNew }) => (
              <EditedPageItem key={id}>
                <EditedPageBar>
                  <Checkbox checked disabled aria-hidden='true' />
                  <span className='min-w-0 flex-1 truncate font-medium'>
                    {name}
                  </span>
                  <EditedPageBadge isNew={isNew} />
                </EditedPageBar>
                {!isNew && (
                  <div className='space-y-1.5'>
                    <Skeleton className='h-4 w-48' />
                    <Skeleton className='h-4 w-40' />
                  </div>
                )}
              </EditedPageItem>
            ))}
          </EditedPages>
        </EditsList>
        <EditedPagePreview>
          <EditedPageBar>
            <Skeleton className='h-4 w-24' />
            <SegmentedControl
              aria-label='Version'
              value='after'
              className='ml-auto'
            >
              <SegmentedControlItem
                value='before'
                className='w-auto px-3'
                disabled
              >
                Before
              </SegmentedControlItem>
              <SegmentedControlItem
                value='after'
                className='w-auto px-3'
                disabled
              >
                After
              </SegmentedControlItem>
            </SegmentedControl>
          </EditedPageBar>
          <DraftSite>
            <SitePreviewSkeleton />
          </DraftSite>
        </EditedPagePreview>
      </EditsLayout>
    </DraftArea>
  );
}
