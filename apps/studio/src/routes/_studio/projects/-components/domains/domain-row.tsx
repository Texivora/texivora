import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@texivora/ui/components/collapsible';
import { ChevronRight } from 'lucide-react';
import type { SiteDomain } from '../../-utils/domains';
import { DomainSetup } from './domain-setup';
import { DomainStatus } from './domain-status';

/** One domain. It opens by itself while there is still something to do. */
export function DomainRow({
  partId,
  domain,
  pointsTo,
  published,
}: {
  partId: string;
  domain: SiteDomain;
  pointsTo: string;
  /** A domain shows its site only while the site is published. */
  published: boolean;
}) {
  return (
    <Collapsible defaultOpen={domain.status !== 'live'}>
      <CollapsibleTrigger className='group flex w-full min-w-0 cursor-pointer items-center gap-2 py-2 text-left'>
        <ChevronRight className='size-4 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-90' />
        <span className='min-w-0 flex-1 truncate font-medium'>
          {domain.domain}
        </span>
        <DomainStatus status={domain.status} published={published} />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <DomainSetup
          partId={partId}
          domain={domain}
          pointsTo={pointsTo}
          published={published}
        />
      </CollapsibleContent>
    </Collapsible>
  );
}
