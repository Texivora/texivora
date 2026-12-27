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
  acceptAppEditsMutationOptions,
  type EditedPage,
  savedAppQueryOptions,
} from '../../../-utils/app-edits';
import { assetUrl } from '../../../-utils/asset-files';
import { SitePreview, SitePreviewSkeleton } from '../../site-preview';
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
import { PageChanges } from './page-changes';
import { EditsSkeleton } from './skeleton';

const draftRoute = getRouteApi('/_studio/projects/$projectId/drafts/$draftId');

/** Every page an agent changed, before and after, to take all or some. */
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
  const { pages, current } = useShownPage();

  return (
    <EditsLayout>
      <EditsList>
        <EditedPages aria-label='Changed pages'>
          {pages.map((page) => (
            <EditedPageItem
              key={page.id}
              aria-current={page === current ? 'page' : undefined}
            >
              <EditedPageBar>
                <ChoosePage page={page} />
                <OpenPage page={page} />
                <EditedPageBadge isNew={!page.before} />
              </EditedPageBar>
              <PageChanges page={page} />
              {page.before?.changedSince && (
                <p className='rounded-md bg-warning-muted p-2 text-xs'>
                  This page was saved again after the agent started on it.
                  Accepting replaces what was saved.
                </p>
              )}
            </EditedPageItem>
          ))}
        </EditedPages>
        <AddedWithPages />
      </EditsList>
      <PageComparison />
    </EditsLayout>
  );
}

/**
 * The page to look at: the one chosen in the list, or the one that a link in
 * the site led to, before or after the changes.
 */
function useShownPage() {
  const { projectId, draftId } = draftRoute.useParams();
  const { review } = useAppEdits();
  const { files = [], pages = [] } = review.data ?? {};
  const { page: linked, change, version = 'after' } = draftRoute.useSearch();
  const saved = useQuery({
    ...savedAppQueryOptions(projectId, draftId),
    enabled: version === 'before',
  });
  const site = version === 'before' ? saved.data : { files, pages };

  function fileOf({ id }: EditedPage) {
    return site?.pages.find((page) => page.id === id)?.file;
  }

  const current = linked
    ? pages.find((page) => fileOf(page) === linked)
    : (pages.find(({ id }) => id === change) ?? pages[0]);

  return {
    pages,
    current,
    version,
    saved,
    files: site?.files,
    file: linked ?? (current && fileOf(current)),
  };
}

function ChoosePage({ page: { id, name } }: { page: EditedPage }) {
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

function OpenPage({ page: { id, name } }: { page: EditedPage }) {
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
function AddedWithPages() {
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

/** A page as it is, or with the changes. */
function PageComparison() {
  const { projectId } = draftRoute.useParams();
  const navigate = useNavigate();
  const { current, version, saved, files, file } = useShownPage();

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
    <EditedPagePreview>
      <EditedPageBar>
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
      </EditedPageBar>
      <DraftSite>
        {version === 'before' && saved.isPending && (
          <SitePreviewSkeleton
            role='status'
            aria-label='Loading the page before the changes'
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
            There is nothing to show yet. This page is made for each item of a
            collection, and none is published.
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
    </EditedPagePreview>
  );
}
