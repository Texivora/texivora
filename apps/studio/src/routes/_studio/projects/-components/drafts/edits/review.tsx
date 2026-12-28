import { useMutationState, useQuery } from '@tanstack/react-query';
import { getRouteApi, useNavigate } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { Checkbox } from '@texivora/ui/components/checkbox';
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@texivora/ui/components/segmented-control';
import { useAppEdits } from '../../../-hooks/app-edits';
import {
  type AppEdit,
  acceptAppEditsMutationOptions,
  editsOf,
  savedAppQueryOptions,
} from '../../../-utils/app-edits';
import { assetUrl } from '../../../-utils/asset-files';
import { SitePreview, SitePreviewSkeleton } from '../../site-preview';
import { DraftArea, DraftSite } from '../layout';
import {
  ComponentChanges,
  ItemChanges,
  PageChanges,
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
import { EditsSkeleton } from './skeleton';

const draftRoute = getRouteApi('/_studio/projects/$projectId/drafts/$draftId');

/** Everything an agent changed, before and after, to take all or some. */
export function EditsReview() {
  const { draftId } = draftRoute.useParams();
  const { review } = useAppEdits();
  const { mutationKey } = acceptAppEditsMutationOptions(draftId);
  const notAccepted = useMutationState({
    filters: { mutationKey, exact: true },
    select: ({ state }) => state.error,
  }).at(-1);

  if (review.isPending) {
    return <EditsSkeleton />;
  }

  if (review.isError) {
    return (
      <div role='alert' className='space-y-2 p-4 text-sm'>
        <p>{review.error.message}</p>
        <Button size='sm' onClick={() => void review.refetch()}>
          Retry
        </Button>
      </div>
    );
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
  const { pages, components, variables, collections, items, current } =
    useShownEdit();
  const filled = [...new Set(items.map(({ collection }) => collection))];

  return (
    <EditsLayout>
      <EditsList>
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
                  <EditBadge isNew={!page.before} />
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
                  <EditBadge isNew={false} />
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
                  <EditBadge isNew={false} />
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
                  <EditBadge isNew={false} />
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
                    <EditBadge isNew={!item.before} />
                  </EditBar>
                  <ItemChanges item={item} />
                  {item.before?.changedSince && <ChangedSince />}
                </EditItem>
              ))}
          </EditGroup>
        ))}
        <AddedWithEdits />
      </EditsList>
      <EditComparison />
    </EditsLayout>
  );
}

function ChangedSince() {
  return (
    <p className='rounded-md bg-warning-muted p-2 text-xs'>
      This was saved again after the agent started on it. Accepting replaces
      what was saved.
    </p>
  );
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
  } = review.data ?? {};
  const { page: linked, change, version = 'after' } = draftRoute.useSearch();
  const saved = useQuery({
    ...savedAppQueryOptions(projectId, draftId),
    enabled: version === 'before',
  });
  const all = review.data ? editsOf(review.data) : [];
  const site = version === 'before' ? saved.data : { files, pages: all };

  function fileOf({ id }: AppEdit) {
    return site?.pages.find((page) => page.id === id)?.file;
  }

  const current = linked
    ? all.find((edit) => fileOf(edit) === linked)
    : (all.find(({ id }) => id === change) ?? all[0]);

  return {
    pages,
    components,
    variables,
    collections,
    items,
    current,
    version,
    saved,
    files: site?.files,
    file: linked ?? (current && fileOf(current)),
  };
}

function ChooseEdit({ edit: { id, name } }: { edit: AppEdit }) {
  const { chosen } = useAppEdits();
  const navigate = useNavigate();

  return (
    <Checkbox
      aria-label={`Accept ${name}`}
      checked={chosen.includes(id)}
      onCheckedChange={(checked) =>
        void navigate({
          to: '.',
          replace: true,
          search: ({ without = [], ...previous }) => ({
            ...previous,
            without: checked
              ? without.filter((item) => item !== id)
              : [...without, id],
          }),
        })
      }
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

const addedKinds = [
  { key: 'components', label: 'Components' },
  { key: 'collections', label: 'Collections' },
  { key: 'variables', label: 'Variables' },
  { key: 'images', label: 'Images' },
] as const;

/** What else the draft has, which comes with whatever is accepted first. */
function AddedWithEdits() {
  const { review } = useAppEdits();
  const added = review.data?.added;
  const kinds = addedKinds.filter(({ key }) => added?.[key].length);

  if (!added || kinds.length === 0) {
    return null;
  }

  return (
    <section aria-labelledby='added-heading' className='space-y-1.5 text-xs'>
      <h2 id='added-heading' className='font-medium'>
        New in the project with any of them
      </h2>
      <dl className='space-y-1'>
        {kinds.map(({ key, label }) => (
          <div key={key}>
            <dt className='inline text-muted-foreground'>{label}: </dt>
            <dd className='inline break-words'>{added[key].join(', ')}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** Why a change has no page to look at. */
function nothingToShow(edit: AppEdit | undefined) {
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
  const { current, version, saved, files, file } = useShownEdit();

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
          <SegmentedControlItem value='after' className='w-auto px-3'>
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
        {files && !file && (
          <p className='text-sm text-muted-foreground'>
            {nothingToShow(current)}
          </p>
        )}
        {files && file && (
          <SitePreview
            title={`${current?.name ?? 'The app'} ${version} the changes`}
            files={files}
            page={file}
            // Named after the image, which the draft shows from the library.
            imageSrc={(name) =>
              assetUrl(projectId, name.replace(/\.[a-z]+$/, ''))
            }
          />
        )}
      </DraftSite>
    </EditPreview>
  );
}
