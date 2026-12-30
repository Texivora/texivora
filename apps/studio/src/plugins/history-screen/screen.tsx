import { useSuspenseInfiniteQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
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
  type HistoryEntry,
  type HistoryRun,
  historyDays,
  historyQueryOptions,
} from './entries';
import {
  HistoryArea,
  HistoryDays,
  HistoryDayTitle,
  HistoryRow,
  HistoryRowDetail,
  HistoryRowIcon,
  HistoryRowsSkeleton,
  HistoryRowText,
  HistoryRowTime,
  HistoryRowTitle,
} from './list';

const projectRoute = getRouteApi('/_studio/projects/$projectId');
const time = new Intl.DateTimeFormat('en', { timeStyle: 'short' });

const kindIcons: Record<
  Exclude<HistoryEntry['kind'], 'event' | 'draft'>,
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

function EntryIcon({ entry }: { entry: HistoryEntry }) {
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

function Entry({ run: { entry, title, detail, times } }: { run: HistoryRun }) {
  return (
    <HistoryRow>
      <HistoryRowIcon>
        <EntryIcon entry={entry} />
      </HistoryRowIcon>
      <HistoryRowText>
        <HistoryRowTitle>
          {title}
          {times > 1 && (
            <span className='text-muted-foreground'> · {times} times</span>
          )}
        </HistoryRowTitle>
        <HistoryRowDetail>{detail}</HistoryRowDetail>
      </HistoryRowText>
      <HistoryRowTime
        dateTime={entry.at.toISOString()}
        title={entry.at.toLocaleString()}
      >
        {time.format(entry.at)}
      </HistoryRowTime>
    </HistoryRow>
  );
}

function Entries() {
  const { projectId } = projectRoute.useParams();
  const scroller = useRef<HTMLDivElement>(null);
  const history = useSuspenseInfiniteQuery(historyQueryOptions(projectId));
  const entries = history.data.pages.flatMap((page) => page.entries);

  if (entries.length === 0 && !history.hasNextPage) {
    return (
      <PaneEmpty
        icon={<Clock />}
        title='Nothing has changed yet'
        description='Everything that people and agents change in this project is listed here.'
      />
    );
  }

  return (
    <HistoryArea ref={scroller}>
      <HistoryDays>
        {historyDays(entries).map(({ title, runs }) => (
          <section key={title} aria-label={title}>
            <HistoryDayTitle>{title}</HistoryDayTitle>
            <ul>
              {runs.map((run) => (
                <Entry key={run.entry.key} run={run} />
              ))}
            </ul>
          </section>
        ))}
        {history.hasNextPage && !history.isFetchNextPageError && (
          <div>
            {!history.isFetching && (
              <ListEnd
                key={history.data.pages.length}
                scroller={scroller}
                margin='600px'
                onReach={() => void history.fetchNextPage()}
              />
            )}
            <HistoryRowsSkeleton count={6} />
          </div>
        )}
        {history.isFetchNextPageError && (
          <div
            role='alert'
            className='flex flex-wrap items-center justify-center gap-2 py-4 text-sm text-muted-foreground'
          >
            Unable to load what happened before this.
            <Button
              type='button'
              size='sm'
              variant='outline'
              onClick={() => void history.fetchNextPage()}
            >
              Try again
            </Button>
          </div>
        )}
      </HistoryDays>
    </HistoryArea>
  );
}

export default function HistoryScreen() {
  return (
    <StudioScreenBoundary subject='history'>
      <Entries />
    </StudioScreenBoundary>
  );
}
