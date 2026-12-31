import { Skeleton } from '@texivora/ui/components/skeleton';
import { ChevronRight } from 'lucide-react';
import { ProjectPaneSkeleton } from '../pane-skeleton';
import { SiteSection, SiteSectionList } from '../site-section';
import { AddDomain } from './add-domain';
import { DomainsIntro } from './domains-intro';

/** A site's domains while they load. */
export function DomainsLoading() {
  return (
    <>
      <DomainsIntro />
      <fieldset disabled className='min-w-0'>
        <AddDomain />
      </fieldset>
      <SiteSectionList aria-hidden='true'>
        <li className='flex items-center gap-2 py-2'>
          <ChevronRight className='size-4 shrink-0 text-muted-foreground' />
          <Skeleton className='h-3.5 w-40' />
          <Skeleton className='ml-auto h-5.5 w-12 rounded-full' />
        </li>
      </SiteSectionList>
    </>
  );
}

/** The whole screen while it loads. */
export function DomainsSkeleton() {
  return (
    <ProjectPaneSkeleton label='domains'>
      <SiteSection>
        <DomainsLoading />
      </SiteSection>
    </ProjectPaneSkeleton>
  );
}
