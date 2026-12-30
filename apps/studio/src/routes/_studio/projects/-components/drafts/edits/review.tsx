import { useMutationState, useQuery } from '@tanstack/react-query';
import { getRouteApi, useNavigate } from '@tanstack/react-router';
import { Badge } from '@texivora/ui/components/badge';
import { Button } from '@texivora/ui/components/button';
import { Checkbox } from '@texivora/ui/components/checkbox';
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@texivora/ui/components/segmented-control';
import type { ReactNode } from 'react';
import {
  useAppEdits,
  useDraftUpdates,
  useLeftOut,
  useNewDeletions,
} from '../../../-hooks/app-edits';
import {
  type AppEdit,
  acceptAppEditsMutationOptions,
  editsOf,
  isRemoved,
  savedAppQueryOptions,
} from '../../../-utils/app-edits';
import { assetUrl, projectFileUrl } from '../../../-utils/asset-files';
import { SitePreview, SitePreviewSkeleton } from '../../site-preview';
import { DraftError } from '../error';
import { DraftArea, DraftSite } from '../layout';
import { AddedWithEdits } from './added';
import {
  ComponentChanges,
  ItemChanges,
  NameChanges,
  PageChanges,
  PluginValues,
  VariableChanges,
} from './changes';
import { CollectionChanges } from './collection-changes';
import {
  EditBadge,
  EditBar,
  EditGroup,
  EditItem,
  EditPreview,
  EditsLayout,
  EditsList,
} from './layout';
import { RedirectCounts, RedirectsComparison } from './redirect-changes';
import { RemovalDetails } from './removal-details';
import { EditsSkeleton } from './skeleton';

const draftRoute = getRouteApi('/_studio/projects/$projectId/drafts/$draftId');

/** Everything an agent changed, before and after, to take all or some. */
export function EditsReview() {
  const { draftId } = draftRoute.useParams();
  const { review } = useAppEdits();
  const { leaveOut } = useLeftOut();
  useDraftUpdates(draftId, review);
  useNewDeletions(draftId, review.data, leaveOut);
  const { mutationKey } = acceptAppEditsMutationOptions(draftId);
  const notAccepted = useMutationState({
    filters: { mutationKey, exact: true },
    select: ({ state }) => state.error,
  }).at(-1);

  if (review.isPending) {
    return <EditsSkeleton />;
  }

  if (review.isError) {
    return <DraftError draft={review} />;
  }

  return (
    <DraftArea>
      {/* Not a notification, which would cover the button to try again. */}
      {notAccepted && (
        <p role='alert' className='text-sm text-destructive'>
          {notAccepted.message}
        </p>
      )}
      <Edits />
    </DraftArea>
  );
}

function Edits() {
  const {
    removed,
    pages,
    components,
    variables,
    collections,
    items,
    rename,
    redirects,
    actions,
    added,
    current,
  } = useShownEdit();
  const filled = [...new Set(items.map(({ collection }) => collection))];

  return (
    <EditsLayout>
      <EditsList>
        {removed.length > 0 && (
          <EditGroup
            title='Deleted'
            description='Accepting deletes these. Studio cannot bring them back.'
          >
            {removed.map((removal) => (
              <EditItem
                key={removal.id}
                aria-current={removal === current ? 'page' : undefined}
              >
                <EditBar>
                  <ChooseEdit edit={removal} />
                  <OpenEdit edit={removal} />
                  <EditBadge change='removed' />
                </EditBar>
                <RemovalDetails removal={removal} />
                {removal.before.changedSince && (
                  <ChangedSince>
                    This was saved again after the agent chose to delete it.
                  </ChangedSince>
                )}
              </EditItem>
            ))}
          </EditGroup>
        )}
        {pages.length > 0 && (
          <EditGroup title='Pages'>
            {pages.map((page) => (
              <EditItem
                key={page.id}
                aria-current={page === current ? 'page' : undefined}
              >
                <EditBar>
                  <ChooseEdit edit={page} />
                  <OpenEdit edit={page} />
                  <EditBadge change={page.before ? 'changed' : 'added'} />
                </EditBar>
                <PageChanges page={page} />
                {page.before?.changedSince && <ChangedSince />}
              </EditItem>
            ))}
          </EditGroup>
        )}
        {components.length > 0 && (
          <EditGroup title='Components'>
            {components.map((component) => (
              <EditItem
                key={component.id}
                aria-current={component === current ? 'page' : undefined}
              >
                <EditBar>
                  <ChooseEdit edit={component} />
                  <OpenEdit edit={component} />
                  <EditBadge change='changed' />
                </EditBar>
                <ComponentChanges component={component} />
                {component.before.changedSince && <ChangedSince />}
              </EditItem>
            ))}
          </EditGroup>
        )}
        {variables.length > 0 && (
          <EditGroup title='Variables'>
            {variables.map((variable) => (
              <EditItem
                key={variable.id}
                aria-current={variable === current ? 'page' : undefined}
              >
                <EditBar>
                  <ChooseEdit edit={variable} />
                  <OpenEdit edit={variable} />
                  <EditBadge change='changed' />
                </EditBar>
                <VariableChanges variable={variable} />
                {variable.before.changedSince && <ChangedSince />}
              </EditItem>
            ))}
          </EditGroup>
        )}
        {collections.length > 0 && (
          <EditGroup
            title='Collections'
            description='Every item gets these, and published sites show them as soon as you accept them.'
          >
            {collections.map((collection) => (
              <EditItem
                key={collection.id}
                aria-current={collection === current ? 'page' : undefined}
              >
                <EditBar>
                  <ChooseEdit edit={collection} />
                  <OpenEdit edit={collection} />
                  <EditBadge change='changed' />
                </EditBar>
                <CollectionChanges collection={collection} />
                {collection.before.changedSince && <ChangedSince />}
              </EditItem>
            ))}
          </EditGroup>
        )}
        {filled.map((collection) => (
          <EditGroup
            key={collection}
            title={`Items of ${collection}`}
            description='Published sites show these as soon as you accept them.'
          >
            {items
              .filter((item) => item.collection === collection)
              .map((item) => (
                <EditItem
                  key={item.id}
                  aria-current={item === current ? 'page' : undefined}
                >
                  <EditBar>
                    <ChooseEdit edit={item} />
                    <OpenEdit edit={item} />
                    <EditBadge change={item.before ? 'changed' : 'added'} />
                  </EditBar>
                  <ItemChanges item={item} />
                  {item.before?.changedSince && <ChangedSince />}
                </EditItem>
              ))}
          </EditGroup>
        ))}
        {(rename || redirects) && (
          <EditGroup
            title='App'
            description={
              redirects && 'Redirects work as soon as you accept them.'
            }
          >
            {rename && (
              <EditItem aria-current={rename === current ? 'page' : undefined}>
                <EditBar>
                  <ChooseEdit edit={rename} />
                  <OpenEdit edit={rename} />
                  <EditBadge change='changed' />
                </EditBar>
                <NameChanges rename={rename} />
              </EditItem>
            )}
            {redirects && (
              <EditItem
                aria-current={redirects === current ? 'page' : undefined}
              >
                <EditBar>
                  <ChooseEdit edit={redirects} />
                  <OpenEdit edit={redirects} />
                  <EditBadge change='changed' />
                </EditBar>
                <RedirectCounts redirects={redirects} />
              </EditItem>
            )}
          </EditGroup>
        )}
        {actions.length > 0 && (
          <EditGroup
            title='Plugins'
            description='Plugins do these as soon as you accept them.'
          >
            {actions.map((act) => (
              <EditItem
                key={act.id}
                aria-current={act === current ? 'page' : undefined}
              >
                <EditBar>
                  <ChooseEdit edit={act} />
                  <OpenEdit edit={act} />
                  <Badge variant='secondary'>{act.plugin}</Badge>
                </EditBar>
                <PluginValues act={act} />
              </EditItem>
            ))}
          </EditGroup>
        )}
        <AddedWithEdits added={added} />
      </EditsList>
      <EditComparison />
    </EditsLayout>
  );
}

function ChangedSince({
  children = 'This was saved again after the agent started on it. Accepting replaces what was saved.',
}: {
  children?: ReactNode;
}) {
  return <p className='rounded-md bg-warning-muted p-2 text-xs'>{children}</p>;
}

/**
 * The change to look at: the one chosen in the list, or the page that a link
 * in the site led to, before or after the changes.
 */
function useShownEdit() {
  const { projectId, draftId } = draftRoute.useParams();
  const { review } = useAppEdits();
  const {
    files = [],
    pages = [],
    components = [],
    variables = [],
    collections = [],
    items = [],
    removed = [],
    rename,
    redirects,
    actions = [],
    added,
  } = review.data ?? {};
  const { page: linked, change, version: asked } = draftRoute.useSearch();
  const all = review.data ? editsOf(review.data) : [];
  const chosen = all.find(({ id }) => id === change) ?? all[0];
  const version = asked ?? (isRemoved(chosen) ? 'before' : 'after');
  const saved = useQuery({
    ...savedAppQueryOptions(
      projectId,
      draftId,
      version === 'before' ? review.data?.version : undefined,
    ),
  });
  const site = version === 'before' ? saved.data : { files, pages: all };

  function fileOf({ id }: AppEdit) {
    return site?.pages.find((page) => page.id === id)?.file;
  }

  const current = linked ? all.find((edit) => fileOf(edit) === linked) : chosen;

  return {
    removed,
    pages,
    components,
    variables,
    collections,
    items,
    rename,
    redirects,
    actions,
    added,
    current,
    /** Whether the changes leave nothing of it to see. */
    isGone: isRemoved(current ?? chosen),
    version,
    saved,
    files: site?.files,
    file: linked ?? (current && fileOf(current)),
  };
}

function ChooseEdit({ edit: { id, name } }: { edit: AppEdit }) {
  const { without, choose } = useLeftOut();

  return (
    <Checkbox
      aria-label={`Accept ${name}`}
      checked={!without.includes(id)}
      onCheckedChange={(checked) => choose(id, checked === true)}
    />
  );
}

function OpenEdit({ edit: { id, name } }: { edit: AppEdit }) {
  const navigate = useNavigate();

  return (
    <Button
      type='button'
      variant='link'
      className='h-auto min-w-0 flex-1 justify-start p-0 text-foreground'
      onClick={() =>
        void navigate({
          to: '.',
          replace: true,
          search: (previous) => ({
            ...previous,
            change: id,
            page: undefined,
            version: undefined,
          }),
        })
      }
    >
      <span className='truncate'>{name}</span>
    </Button>
  );
}

/** Why a change has no page to look at. */
function nothingToShow(edit: AppEdit | undefined) {
  if (isRemoved(edit)) {
    return 'There is nothing to show. No page of this app shows it.';
  }

  if (edit && 'published' in edit && !edit.published) {
    return 'There is nothing to show. Sites do not show this item.';
  }

  return edit && 'usedOn' in edit
    ? 'There is nothing to show. No page of this app shows it.'
    : 'There is nothing to show yet. This page is made for each item of a collection, and none is published.';
}

/** What a change shows as it is, or with the changes. */
function EditComparison() {
  const { projectId } = draftRoute.useParams();
  const navigate = useNavigate();
  const { current, isGone, version, saved, files, file } = useShownEdit();

  if (current && 'changes' in current) {
    return <RedirectsComparison redirects={current} />;
  }

  if (current && 'values' in current) {
    return (
      <EditPreview>
        <p className='text-sm font-medium'>{current.name}</p>
        <p className='text-sm text-muted-foreground'>
          {current.plugin} does this once you accept it, so there is nothing to
          look at yet.
        </p>
      </EditPreview>
    );
  }

  if (current && 'after' in current) {
    return (
      <EditPreview>
        <p className='text-sm font-medium'>{current.after}</p>
        <p className='text-sm text-muted-foreground'>
          Only Studio shows this name. Visitors do not see it.
        </p>
      </EditPreview>
    );
  }

  const image =
    isRemoved(current) && current.kind === 'image' ? current : undefined;

  function show(next: string) {
    void navigate({
      to: '.',
      replace: true,
      search: (previous) => ({
        ...previous,
        // Its address can differ, so the page itself is what stays.
        ...(current && { change: current.id, page: undefined }),
        version: next === 'before' ? 'before' : undefined,
      }),
    });
  }

  return (
    <EditPreview>
      <EditBar>
        <p className='truncate text-sm font-medium'>{current?.name}</p>
        <SegmentedControl
          aria-label='Version'
          value={version}
          onValueChange={show}
          className='ml-auto'
        >
          <SegmentedControlItem
            value='before'
            className='w-auto px-3'
            disabled={current && !current.before}
          >
            Before
          </SegmentedControlItem>
          <SegmentedControlItem
            value='after'
            className='w-auto px-3'
            disabled={isGone}
          >
            After
          </SegmentedControlItem>
        </SegmentedControl>
      </EditBar>
      <DraftSite>
        {version === 'before' && saved.isPending && (
          <SitePreviewSkeleton
            role='status'
            aria-label='Loading it before the changes'
          />
        )}
        {version === 'before' && saved.isError && (
          <div role='alert' className='space-y-2 text-sm'>
            <p>{saved.error.message}</p>
            <Button size='sm' onClick={() => void saved.refetch()}>
              Retry
            </Button>
          </div>
        )}
        {image && (
          <img
            src={assetUrl(projectId, image.id)}
            alt={image.name}
            className='m-auto max-h-full max-w-full object-contain'
          />
        )}
        {files && !file && !image && (
          <p className='text-sm text-muted-foreground'>
            {nothingToShow(current)}
          </p>
        )}
        {files && file && (
          <SitePreview
            title={`${current?.name ?? 'The app'} ${version} the changes`}
            files={files}
            page={file}
            // A draft has no copies of its own.
            fileSrc={(name) => projectFileUrl(projectId, name)}
          />
        )}
      </DraftSite>
    </EditPreview>
  );
}
