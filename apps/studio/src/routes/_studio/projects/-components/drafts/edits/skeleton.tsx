import { Checkbox } from '@texivora/ui/components/checkbox';
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@texivora/ui/components/segmented-control';
import { Skeleton } from '@texivora/ui/components/skeleton';
import type { ComponentProps } from 'react';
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

type Listed = { id: string; name: string };
type Change = ComponentProps<typeof EditBadge>['change'];

/** The review while it loads. The list of drafts knows its changes already. */
export function EditsSkeleton() {
  const { data: listed } = useListedDraft();
  // As the review lists them, with the new ones last.
  const pages = (listed?.pages ?? []).toSorted(
    (one, other) => Number(one.isNew) - Number(other.isNew),
  );
  const { removed = [], items = [], settings = [] } = listed ?? {};
  const shared = [
    { title: 'Components', listed: listed?.components },
    { title: 'Variables', listed: listed?.variables },
    { title: 'Collections', listed: listed?.collections },
  ].map(({ title, listed: all = [] }) => ({
    title,
    changed: all.filter(({ isNew }) => !isNew),
  }));

  return (
    <DraftArea role='status' aria-label='Loading the changes'>
      <EditsLayout>
        <EditsList>
          {removed.length > 0 && (
            <EditGroup
              title='Deleted'
              description='Accepting deletes these. Pages, components and variables can be recovered in Activity, and nothing else.'
            >
              {removed.map((removal) => (
                <ListedItem key={removal.id} edit={removal} change='removed' />
              ))}
            </EditGroup>
          )}
          {pages.length > 0 && (
            <EditGroup title='Pages'>
              {pages.map((page) => (
                <ListedItem
                  key={page.id}
                  edit={page}
                  change={page.isNew ? 'added' : 'changed'}
                />
              ))}
            </EditGroup>
          )}
          {shared.map(
            ({ title, changed }) =>
              changed.length > 0 && (
                <EditGroup key={title} title={title}>
                  {changed.map((edit) => (
                    <ListedItem key={edit.id} edit={edit} change='changed' />
                  ))}
                </EditGroup>
              ),
          )}
          {items.length > 0 && (
            <EditGroup title='Items'>
              {items.map((item) => (
                <ListedItem
                  key={item.id}
                  edit={item}
                  change={item.isNew ? 'added' : 'changed'}
                />
              ))}
            </EditGroup>
          )}
          {settings.length > 0 && (
            <EditGroup title='App'>
              {settings.map((setting) => (
                <ListedItem key={setting.id} edit={setting} change='changed' />
              ))}
            </EditGroup>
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

function ListedItem({
  edit: { name },
  change,
}: {
  edit: Listed;
  change: Change;
}) {
  return (
    <EditItem>
      <EditBar>
        <Checkbox checked disabled aria-hidden='true' />
        <span className='min-w-0 flex-1 truncate font-medium'>{name}</span>
        <EditBadge change={change} />
      </EditBar>
      {change !== 'added' && (
        <div className='space-y-1.5'>
          <Skeleton className='h-4 w-48' />
          <Skeleton className='h-4 w-40' />
        </div>
      )}
    </EditItem>
  );
}
