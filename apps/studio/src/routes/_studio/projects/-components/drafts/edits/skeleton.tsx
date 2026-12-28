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
  EditBadge,
  EditBar,
  EditGroup,
  EditItem,
  EditPreview,
  EditsLayout,
  EditsList,
} from './layout';

type ListedEdit = { id: string; name: string; isNew: boolean };

/** The review while it loads. The list of drafts knows its changes already. */
export function EditsSkeleton() {
  const { data: listed } = useListedDraft();
  // As the review lists them, with the new ones last.
  const pages = (listed?.pages ?? []).toSorted(
    (one, other) => Number(one.isNew) - Number(other.isNew),
  );
  const shared = [
    { title: 'Components', listed: listed?.components },
    { title: 'Variables', listed: listed?.variables },
  ].map(({ title, listed: all = [] }) => ({
    title,
    changed: all.filter(({ isNew }) => !isNew),
  }));

  return (
    <DraftArea role='status' aria-label='Loading the changes'>
      <EditsLayout>
        <EditsList>
          {pages.length > 0 && (
            <EditGroup title='Pages'>
              {pages.map((page) => (
                <ListedItem key={page.id} edit={page} />
              ))}
            </EditGroup>
          )}
          {shared.map(
            ({ title, changed }) =>
              changed.length > 0 && (
                <EditGroup key={title} title={title}>
                  {changed.map((edit) => (
                    <ListedItem key={edit.id} edit={edit} />
                  ))}
                </EditGroup>
              ),
          )}
        </EditsList>
        <EditPreview>
          <EditBar>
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
          </EditBar>
          <DraftSite>
            <SitePreviewSkeleton />
          </DraftSite>
        </EditPreview>
      </EditsLayout>
    </DraftArea>
  );
}

function ListedItem({ edit: { name, isNew } }: { edit: ListedEdit }) {
  return (
    <EditItem>
      <EditBar>
        <Checkbox checked disabled aria-hidden='true' />
        <span className='min-w-0 flex-1 truncate font-medium'>{name}</span>
        <EditBadge isNew={isNew} />
      </EditBar>
      {!isNew && (
        <div className='space-y-1.5'>
          <Skeleton className='h-4 w-48' />
          <Skeleton className='h-4 w-40' />
        </div>
      )}
    </EditItem>
  );
}
