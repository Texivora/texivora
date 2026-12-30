import { useQuery } from '@tanstack/react-query';
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import { Alert, AlertDescription } from '@texivora/ui/components/alert';
import { Button } from '@texivora/ui/components/button';
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@texivora/ui/components/segmented-control';
import { TriangleAlert } from 'lucide-react';
import { ThemeChangeChip } from '../../routes/_studio/-components/agent-drafts/theme-change-chip';
import {
  Change,
  ChangeLabel,
  Changes,
  ElementChanges,
  TextChange,
} from '../../routes/_studio/projects/-components/drafts/edits/changes';
import {
  EditBadge,
  EditBar,
  EditGroup,
  EditItem,
  EditPreview,
  EditsLayout,
  EditsList,
} from '../../routes/_studio/projects/-components/drafts/edits/layout';
import {
  DraftArea,
  DraftSite,
} from '../../routes/_studio/projects/-components/drafts/layout';
import {
  SitePreview,
  SitePreviewSkeleton,
} from '../../routes/_studio/projects/-components/site-preview';
import { projectFileUrl } from '../../routes/_studio/projects/-utils/asset-files';
import { PaneEmpty } from '../../routes/_studio/projects/$projectId/-layout';
import { fieldTypeLabels } from '../../routes/_studio/projects/$projectId/data/-utils/collection-presets';
import {
  type ActivityChange,
  activityDrawingQueryOptions,
  activityEntryQueryOptions,
  detailOf,
  titleOf,
} from './entries';
import {
  ActivityEntryBar,
  ActivityEntrySkeleton,
  ActivityRowDetail,
  ActivityRowTime,
  ActivityRowTitle,
} from './list';
import { Recover } from './recover';

const projectRoute = getRouteApi('/_studio/projects/$projectId');
const screenRoute = getRouteApi('/_studio/projects/$projectId/$screen');
const time = new Intl.DateTimeFormat('en', {
  dateStyle: 'medium',
  timeStyle: 'short',
});

const groups: { title: string; kinds: readonly ActivityChange['kind'][] }[] = [
  { title: 'Pages', kinds: ['page'] },
  { title: 'Components', kinds: ['component'] },
  { title: 'Variables', kinds: ['variable'] },
  { title: 'Collections', kinds: ['collection'] },
  { title: 'Items', kinds: ['item'] },
  { title: 'Theme', kinds: ['theme'] },
  { title: 'Images', kinds: ['image'] },
  { title: 'App', kinds: ['name', 'redirects'] },
  { title: 'Plugins', kinds: ['action'] },
];
/** What keeps its versions, so that a page can show it as it was. */
const drawnKinds: readonly ActivityChange['kind'][] = [
  'page',
  'component',
  'variable',
  'theme',
];

/** One entry of the activity: what it changed, before and after. */
export function ActivityEntryView() {
  const { projectId } = projectRoute.useParams();
  const { entry: key = '', from } = screenRoute.useSearch();
  const opened = useQuery(activityEntryQueryOptions(projectId, key, from));

  if (opened.isPending) {
    return <ActivityEntrySkeleton />;
  }

  if (opened.isError) {
    return (
      <>
        <ActivityEntryBar />
        <DraftArea role='alert'>
          <PaneEmpty
            icon={<TriangleAlert />}
            title='This can’t be shown'
            description={opened.error.message}
          >
            <Button
              size='sm'
              variant='outline'
              onClick={() => void opened.refetch()}
            >
              Retry
            </Button>
          </PaneEmpty>
        </DraftArea>
      </>
    );
  }

  const { entry } = opened.data;

  return (
    <>
      <ActivityEntryBar>
        <ActivityRowTitle className='truncate font-medium'>
          {titleOf(entry)}
        </ActivityRowTitle>
        <ActivityRowDetail className='truncate'>
          {detailOf(entry)} ·{' '}
          <ActivityRowTime dateTime={entry.at.toISOString()}>
            {time.format(entry.at)}
          </ActivityRowTime>
        </ActivityRowDetail>
      </ActivityEntryBar>
      <DraftArea>
        <EntryChanges />
      </DraftArea>
    </>
  );
}

/**
 * The change to look at: the one chosen in the list, or the page that a link
 * in the site led to, before or after the entry.
 */
function useShownChange() {
  const { projectId } = projectRoute.useParams();
  const {
    entry: key = '',
    from,
    change,
    page: linked,
    version: asked,
  } = screenRoute.useSearch();
  const { data } = useQuery(activityEntryQueryOptions(projectId, key, from));
  const changes = data?.changes ?? [];
  const chosen =
    changes.find(({ id }) => id === change) ??
    changes.find(({ kind }) => drawnKinds.includes(kind)) ??
    changes[0];
  const version = asked ?? (chosen?.change === 'removed' ? 'before' : 'after');
  const isDrawn =
    data?.isDrawn === true &&
    chosen !== undefined &&
    drawnKinds.includes(chosen.kind);
  const site = useQuery({
    ...activityDrawingQueryOptions(projectId, key, version, from),
    enabled: isDrawn,
  });

  function fileOf({ id }: ActivityChange) {
    return site.data?.pages.find((page) => page.id === id)?.file;
  }

  return {
    changes,
    chosen,
    /** Nothing, while it shows a page that the entry did not change. */
    current: linked ? changes.find((item) => fileOf(item) === linked) : chosen,
    version,
    isDrawn,
    site,
    file: linked ?? (chosen && fileOf(chosen)),
  };
}

function EntryChanges() {
  const { changes, current } = useShownChange();

  if (changes.length === 0) {
    return (
      <p className='text-sm text-muted-foreground'>
        Nothing that you can see is different after this.
      </p>
    );
  }

  return (
    <EditsLayout>
      <EditsList>
        {groups
          .map(({ title, kinds }) => ({
            title,
            items: changes.filter(({ kind }) => kinds.includes(kind)),
          }))
          .filter(({ items }) => items.length > 0)
          .map(({ title, items }) => (
            <EditGroup key={title} title={title}>
              {items.map((change) => (
                <EditItem
                  key={change.id}
                  aria-current={change === current ? 'page' : undefined}
                >
                  <EditBar>
                    <OpenChange change={change} />
                    {change.kind !== 'action' && (
                      <EditBadge change={change.change} />
                    )}
                  </EditBar>
                  <ChangeDetails change={change} />
                </EditItem>
              ))}
            </EditGroup>
          ))}
      </EditsList>
      <ChangeComparison />
    </EditsLayout>
  );
}

function OpenChange({ change: { id, name } }: { change: ActivityChange }) {
  return (
    <Button
      variant='link'
      className='h-auto min-w-0 flex-1 justify-start p-0 text-foreground'
      asChild
    >
      <Link
        to='.'
        replace
        search={(previous) => ({
          ...previous,
          change: id,
          page: undefined,
          version: undefined,
        })}
      >
        <span className='truncate'>{name}</span>
      </Link>
    </Button>
  );
}

const fieldChanges = [
  { change: 'added', label: 'New fields', className: 'text-success' },
  { change: 'changed', label: 'Changed', className: 'text-info' },
  { change: 'removed', label: 'Removed', className: 'text-destructive' },
] as const;

type ChangedField = NonNullable<ActivityChange['fields']>[number];

function fieldChange({ before, after }: ChangedField) {
  if (!before) {
    return 'added';
  }

  return after ? 'changed' : 'removed';
}

function fieldText({ before, after }: ChangedField) {
  const field = after ?? before;

  return field && `${field.name} (${fieldTypeLabels[field.type]})`;
}

function ChangeDetails({
  change: { details, elements, fields = [], theme = [] },
}: {
  change: ActivityChange;
}) {
  return (
    <Changes>
      {details.map(({ label, before, after }, index) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: labels can repeat
        <Change key={index}>
          <ChangeLabel className='break-words'>{label}</ChangeLabel>
          <TextChange before={before} after={after} />
        </Change>
      ))}
      {elements && <ElementChanges changes={elements} />}
      {fieldChanges.map(({ change, label, className }) => {
        const own = fields.filter((field) => fieldChange(field) === change);

        return (
          own.length > 0 && (
            <Change key={change}>
              <ChangeLabel className={className}>{label}</ChangeLabel>
              <dd className='min-w-0 break-words'>
                {own.map(fieldText).join(', ')}
              </dd>
            </Change>
          )
        );
      })}
      {theme.length > 0 && (
        <Change className='grid-cols-1'>
          <ChangeLabel className='sr-only'>Changed</ChangeLabel>
          <dd className='flex flex-wrap gap-1'>
            {theme.map((change) => (
              <ThemeChangeChip
                key={`${change.kind}-${change.id}`}
                change={change}
              />
            ))}
          </dd>
        </Change>
      )}
    </Changes>
  );
}

/** What a change looked like before and after the entry. */
function ChangeComparison() {
  const { projectId } = projectRoute.useParams();
  const navigate = useNavigate();
  const { chosen, current, version, isDrawn, site, file } = useShownChange();

  if (!chosen || !drawnKinds.includes(chosen.kind)) {
    return (
      <EditPreview>
        <p className='text-sm font-medium'>{chosen?.name}</p>
        <p className='text-sm text-muted-foreground'>
          There is no page to look at for this. The list says what changed.
        </p>
      </EditPreview>
    );
  }

  function show(next: string) {
    void navigate({
      to: '.',
      replace: true,
      search: (previous) => ({
        ...previous,
        // Its address can differ, so the page itself is what stays.
        ...(current && { change: current.id, page: undefined }),
        version: next === 'before' ? 'before' : 'after',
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
            disabled={current?.change === 'added'}
          >
            Before
          </SegmentedControlItem>
          <SegmentedControlItem
            value='after'
            className='w-auto px-3'
            disabled={current?.change === 'removed'}
          >
            After
          </SegmentedControlItem>
        </SegmentedControl>
        {current && <Recover change={current} version={version} />}
      </EditBar>
      <DraftSite>
        {!isDrawn && (
          <p className='text-sm text-muted-foreground'>
            You can’t open pages in this project, so there is nothing to look
            at. The list says what changed.
          </p>
        )}
        {isDrawn && site.isPending && (
          <SitePreviewSkeleton
            role='status'
            aria-label={`Loading it ${version} the changes`}
          />
        )}
        {site.isError && (
          <Alert variant='destructive'>
            <AlertDescription>
              Unable to show how this was. Something that it used can be gone.
              The list still says what changed.
              <Button variant='link' onClick={() => void site.refetch()}>
                Retry
              </Button>
            </AlertDescription>
          </Alert>
        )}
        {site.isSuccess && !file && (
          <p className='text-sm text-muted-foreground'>
            There is nothing to show. No page of a website showed it.
          </p>
        )}
        {site.isSuccess && file && (
          <SitePreview
            title={`${current?.name ?? 'The app'} ${version} the changes`}
            files={site.data.files}
            page={file}
            // It has no copies of its own.
            fileSrc={(name) => projectFileUrl(projectId, name)}
          />
        )}
      </DraftSite>
    </EditPreview>
  );
}
