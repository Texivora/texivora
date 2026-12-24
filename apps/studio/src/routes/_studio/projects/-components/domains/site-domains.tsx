import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import type { ReactNode } from 'react';
import { useProjectPermission } from '../../-hooks/project-access';
import { domainsQueryOptions } from '../../-utils/domains';
import { AddDomain } from './add-domain';
import { DomainRow } from './domain-row';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

function DomainsSection({ children }: { children: ReactNode }) {
  return (
    <section aria-labelledby='domains-heading' className='space-y-2 text-sm'>
      <h3 id='domains-heading' className='font-medium'>
        Domains
      </h3>
      {children}
    </section>
  );
}

/** The owner's own domains for a site, for people who manage the project. */
export function SiteDomains({
  partId,
  published,
}: {
  partId: string;
  published: boolean;
}) {
  const { projectId } = projectRoute.useParams();
  const canManage = useProjectPermission('manage');
  const domains = useQuery({
    ...domainsQueryOptions(projectId, partId),
    enabled: canManage,
  });

  if (!canManage || domains.isPending) {
    return null;
  }

  if (domains.isError) {
    return (
      <DomainsSection>
        <div role='alert' className='flex items-center gap-2'>
          <p>Unable to load domains.</p>
          <Button
            size='sm'
            variant='outline'
            className='cursor-pointer'
            onClick={() => void domains.refetch()}
          >
            Retry
          </Button>
        </div>
      </DomainsSection>
    );
  }

  const { pointsTo } = domains.data;

  if (!pointsTo) {
    return (
      <DomainsSection>
        <p className='text-xs text-muted-foreground'>
          Custom domains are not available in this Studio.
        </p>
      </DomainsSection>
    );
  }

  return (
    <DomainsSection>
      {domains.data.domains.length > 0 && (
        <ul className='divide-y rounded-md border px-3'>
          {domains.data.domains.map((domain) => (
            <li key={domain.id}>
              <DomainRow
                partId={partId}
                domain={domain}
                pointsTo={pointsTo}
                published={published}
              />
            </li>
          ))}
        </ul>
      )}
      <AddDomain partId={partId} />
    </DomainsSection>
  );
}
