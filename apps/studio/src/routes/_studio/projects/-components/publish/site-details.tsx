import { getRouteApi, useNavigate } from '@tanstack/react-router';
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@texivora/ui/components/accordion';
import { Button } from '@texivora/ui/components/button';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { SquareArrowOutUpRight } from 'lucide-react';
import { type ReactNode, useEffect } from 'react';
import { loadViews } from '../../../../../lib/plugins';
import { ProjectPlugins } from '../../../-components/plugins/studio-plugins';
import { NewTabLink } from '../../../-components/tabs/new-tab-link';
import { useProjectPermission } from '../../-hooks/project-access';
import { useSiteApp } from '../../-hooks/site-app';
import { useSiteScreens } from '../../-hooks/site-screens';
import { Domains } from '../domains/domains-view';
import { DomainsLoading } from '../domains/skeleton';
import { PaneBoundary } from '../pane-boundary';
import { Redirects } from '../redirects/redirects-view';
import { RedirectsLoading } from '../redirects/skeleton';
import { NewestReleases, NewestReleasesSkeleton } from './newest-releases';
import { SiteScreen } from './site-screen';

/** Only its plugin knows what a screen looks like, so this is about a form. */
function ScreenSkeleton() {
  return (
    <div role='status' aria-label='Loading' className='space-y-4 p-4'>
      {['first', 'second', 'third'].map((field) => (
        <div key={field} className='space-y-2'>
          <Skeleton className='h-3 w-24' />
          <Skeleton className='h-8 w-full' />
        </div>
      ))}
    </div>
  );
}

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** One thing that a site has, which opens in place or in its own tab. */
function SiteItem({
  path,
  title,
  summary,
  loading,
  children,
}: {
  /** Its own screen, below the app. */
  path: string;
  title: string;
  summary: ReactNode;
  /** The shape of what opens. */
  loading: ReactNode;
  children: ReactNode;
}) {
  const { projectId, partId } = useSiteApp();

  return (
    <AccordionItem value={path}>
      <AccordionTrigger className='-mx-2 px-2 py-1.5'>
        <span className='flex-1'>{title}</span>
        <span className='text-muted-foreground'>{summary}</span>
      </AccordionTrigger>
      <AccordionContent className='space-y-3 pt-2 pb-3 text-sm'>
        <PaneBoundary subject={title} loading={loading}>
          {children}
        </PaneBoundary>
        <Button size='sm' variant='outline' className='w-full' asChild>
          <NewTabLink href={`/projects/${projectId}/apps/${partId}/${path}`}>
            Open in new tab <SquareArrowOutUpRight />
          </NewTabLink>
        </Button>
      </AccordionContent>
    </AccordionItem>
  );
}

/**
 * What a site has besides its address, one of them open at a time. The URL has
 * which one.
 */
export function SiteDetails({
  releases,
  domains,
}: {
  /** How many there are, once that is known. */
  releases: number | undefined;
  /** How many domains are connected; nothing where there can be none. */
  domains: number | undefined;
}) {
  const { projectId } = useSiteApp();
  const canRedirect = useProjectPermission('workspace.editRedirects');
  const screens = useSiteScreens(projectId);
  const { detail = '' } = projectRoute.useSearch();
  const navigate = useNavigate();

  // Before one is opened, as only its plugin knows how it looks until then.
  useEffect(() => {
    for (const { plugin } of screens) {
      void loadViews(plugin);
    }
  }, [screens]);

  return (
    <Accordion
      type='single'
      collapsible
      value={detail}
      onValueChange={(next) => {
        void navigate({
          to: '.',
          resetScroll: false,
          search: (previous) => ({ ...previous, detail: next || undefined }),
        });
      }}
      className='border-t pt-2'
    >
      {domains !== undefined && (
        <SiteItem
          path='domains'
          title='Domains'
          summary={domains > 0 ? `${domains} connected` : 'Use your own'}
          loading={<DomainsLoading />}
        >
          <Domains />
        </SiteItem>
      )}
      {canRedirect && (
        <SiteItem
          path='redirects'
          title='Redirects'
          summary='Keep old links working'
          loading={<RedirectsLoading />}
        >
          <Redirects />
        </SiteItem>
      )}
      {screens.map(({ id, key, value: { title, summary } }) => (
        <SiteItem
          key={id}
          path={`site/${key}`}
          title={title}
          summary={summary}
          loading={<ScreenSkeleton />}
        >
          {/* The header is outside of what lets a project's plugins use their servers. */}
          <ProjectPlugins projectId={projectId}>
            <div className='-mx-4 border-b'>
              <SiteScreen screen={key} loading={<ScreenSkeleton />} />
            </div>
          </ProjectPlugins>
        </SiteItem>
      ))}
      <SiteItem
        path='releases'
        title='Releases'
        summary={releases ?? <Skeleton className='h-3 w-4' />}
        loading={<NewestReleasesSkeleton total={releases} />}
      >
        <NewestReleases />
      </SiteItem>
    </Accordion>
  );
}
