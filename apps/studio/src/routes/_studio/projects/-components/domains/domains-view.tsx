import { useSuspenseQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { Globe } from 'lucide-react';
import { domainsQueryOptions } from '../../-utils/domains';
import { releasesQueryOptions } from '../../-utils/releases';
import { PaneEmpty } from '../../$projectId/-layout';
import { AddDomain } from './add-domain';
import { DomainRow } from './domain-row';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** The owner's own domains for a site. */
export function DomainsView({ partId }: { partId: string }) {
  const { projectId } = projectRoute.useParams();
  const { domains } = useSuspenseQuery(
    domainsQueryOptions(projectId, partId),
  ).data;
  const { liveReleaseId, siteSlug } = useSuspenseQuery(
    releasesQueryOptions(projectId, partId),
  ).data;

  if (!siteSlug) {
    return (
      <PaneEmpty
        icon={<Globe />}
        title='Publish your site first'
        description='Then you can open it at a domain you own.'
      >
        <Button size='sm' asChild>
          <Link
            to='.'
            search={(previous) => ({ ...previous, panel: 'publish' })}
          >
            Publish
          </Link>
        </Button>
      </PaneEmpty>
    );
  }

  return (
    <div className='min-h-0 flex-1 overflow-y-auto p-6'>
      <section
        aria-label='Domains'
        className='mx-auto max-w-2xl space-y-4 text-sm'
      >
        <p className='text-muted-foreground'>
          Open your site at a domain you own.
        </p>
        <AddDomain partId={partId} />
        {domains.length > 0 && (
          <ul className='divide-y rounded-md border px-3'>
            {domains.map((domain) => (
              <li key={domain.id}>
                <DomainRow
                  partId={partId}
                  domain={domain}
                  published={!!liveReleaseId}
                />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
