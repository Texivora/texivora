import { Button } from '@texivora/ui/components/button';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { ArrowRight, X } from 'lucide-react';
import { ProjectPaneSkeleton } from '../pane-skeleton';
import { SiteSection, SiteSectionList } from '../site-section';
import { AddRedirect } from './add-redirect';
import { RedirectsIntro } from './redirects-intro';

const rows = ['row-1', 'row-2', 'row-3'];

/** A site's redirects while they load. */
export function RedirectsLoading() {
  return (
    <>
      <RedirectsIntro />
      <fieldset disabled className='min-w-0'>
        <AddRedirect />
      </fieldset>
      <SiteSectionList aria-hidden='true'>
        {rows.map((row) => (
          <li key={row} className='flex items-center gap-2 py-2'>
            <Skeleton className='h-3.5 w-28' />
            <ArrowRight className='size-3.5 shrink-0 text-muted-foreground' />
            <Skeleton className='h-3.5 w-32' />
            <Button
              disabled
              type='button'
              size='icon-sm'
              variant='ghost'
              className='ml-auto'
            >
              <X />
            </Button>
          </li>
        ))}
      </SiteSectionList>
    </>
  );
}

/** The whole screen while it loads. */
export function RedirectsSkeleton() {
  return (
    <ProjectPaneSkeleton label='redirects'>
      <SiteSection>
        <RedirectsLoading />
      </SiteSection>
    </ProjectPaneSkeleton>
  );
}
