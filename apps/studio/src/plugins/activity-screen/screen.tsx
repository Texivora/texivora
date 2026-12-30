import { useSuspenseInfiniteQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import {
  AppWindow,
  Braces,
  Clock,
  Component,
  FileText,
  Folder,
  Globe,
  ImageIcon,
  type LucideIcon,
  Palette,
  Puzzle,
  Rocket,
  Table2,
} from 'lucide-react';
import { useRef } from 'react';
import { AgentIcon } from '../../routes/_studio/-components/agent-icon';
import { ListEnd } from '../../routes/_studio/projects/-components/list-end';
import { StudioScreenBoundary } from '../../routes/_studio/projects/-components/plugin-screen-boundary';
import { PaneEmpty } from '../../routes/_studio/projects/$projectId/-layout';
import {
  type ActivityEntry,
  type ActivityRun,
  activityDays,
  activityQueryOptions,
  openedBy,
} from './entries';
import { ActivityEntryView } from './entry';
import {
  ActivityArea,
  ActivityDays,
  ActivityDayTitle,
  ActivityRow,
  ActivityRowDetail,
  ActivityRowIcon,
  ActivityRowLink,
  ActivityRowsSkeleton,
  ActivityRowText,
  ActivityRowTime,
  ActivityRowTitle,
} from './list';

const projectRoute = getRouteApi('/_studio/projects/$projectId');
const screenRoute = getRouteApi('/_studio/projects/$projectId/$screen');
const time = new Intl.DateTimeFormat('en', { timeStyle: 'short' });

const kindIcons: Record<
  Exclude<ActivityEntry['kind'], 'event' | 'draft'>,
  LucideIcon
> = {
  page: FileText,
  components: Component,
  theme: Palette,
  variables: Braces,
  release: Rocket,
  plugin: Puzzle,
};

/** By what the name of an event starts with. */
const eventIcons: Record<string, LucideIcon> = {
  project: Folder,
  application: Folder,
  part: AppWindow,
  page: FileText,
  collection: Table2,
  item: Table2,
  items: Table2,
  project_asset: ImageIcon,
  plugin: Puzzle,
  site_domain: Globe,
  site_redirect: Globe,
};

function EntryIcon({ entry }: { entry: ActivityEntry }) {
  if (entry.agent) {
    return <AgentIcon agent={entry.agent} />;
  }

  if (entry.kind === 'event' || entry.kind === 'draft') {
    const [subject = ''] = entry.kind === 'event' ? entry.event.split('.') : [];
    const Icon = eventIcons[subject] ?? Clock;

    return <Icon aria-hidden />;
  }

  const Icon = kindIcons[entry.kind];

  return <Icon aria-hidden />;
}

function Entry({ run }: { run: ActivityRun }) {
  const { entry, title, detail, times } = run;
  const search = openedBy(run);

  return (
    <ActivityRow isOpenable={search !== undefined}>
      <ActivityRowIcon>
        <EntryIcon entry={entry} />
      </ActivityRowIcon>
      <ActivityRowText>
        <ActivityRowTitle>
          {search ? (
            <ActivityRowLink>
              <Link to='.' search={search}>
                {title}
              </Link>
            </ActivityRowLink>
          ) : (
            title
          )}
          {times > 1 && (
            <span className='text-muted-foreground'> · {times} times</span>
          )}
        </ActivityRowTitle>
        <ActivityRowDetail>{detail}</ActivityRowDetail>
      </ActivityRowText>
      <ActivityRowTime
        dateTime={entry.at.toISOString()}
        title={entry.at.toLocaleString()}
      >
        {time.format(entry.at)}
      </ActivityRowTime>
    </ActivityRow>
  );
}

function Entries() {
  const { projectId } = projectRoute.useParams();
  const scroller = useRef<HTMLDivElement>(null);
  const activity = useSuspenseInfiniteQuery(activityQueryOptions(projectId));
  const entries = activity.data.pages.flatMap((page) => page.entries);

  if (entries.length === 0 && !activity.hasNextPage) {
    return (
      <PaneEmpty
        icon={<Clock />}
        title='Nothing has changed yet'
        description='Everything that people and agents change in this project is listed here.'
      />
    );
  }

  return (
    <ActivityArea ref={scroller}>
      <ActivityDays>
        {activityDays(entries).map(({ title, runs }) => (
          <section key={title} aria-label={title}>
            <ActivityDayTitle>{title}</ActivityDayTitle>
            <ul>
              {runs.map((run) => (
                <Entry key={run.entry.key} run={run} />
              ))}
            </ul>
          </section>
        ))}
        {activity.hasNextPage && !activity.isFetchNextPageError && (
          <div>
            {!activity.isFetching && (
              <ListEnd
                key={activity.data.pages.length}
                scroller={scroller}
                margin='600px'
                onReach={() => void activity.fetchNextPage()}
              />
            )}
            <ActivityRowsSkeleton count={6} />
          </div>
        )}
        {activity.isFetchNextPageError && (
          <div
            role='alert'
            className='flex flex-wrap items-center justify-center gap-2 py-4 text-sm text-muted-foreground'
          >
            Unable to load what happened before this.
            <Button
              type='button'
              size='sm'
              variant='outline'
              onClick={() => void activity.fetchNextPage()}
            >
              Try again
            </Button>
          </div>
        )}
      </ActivityDays>
    </ActivityArea>
  );
}

export default function ActivityScreen() {
  const { entry } = screenRoute.useSearch();

  return (
    <StudioScreenBoundary subject='activity'>
      {entry ? <ActivityEntryView /> : <Entries />}
    </StudioScreenBoundary>
  );
}
