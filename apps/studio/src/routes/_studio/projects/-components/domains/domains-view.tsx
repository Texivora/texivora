import { useSuspenseQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { Globe } from 'lucide-react';
import { domainsQueryOptions } from '../../-utils/domains';
import { releasesQueryOptions } from '../../-utils/releases';
import { PaneEmpty } from '../../$projectId/-layout';
import { SiteSection, SiteSectionList } from '../site-section';
import { AddDomain } from './add-domain';
import { DomainRow } from './domain-row';
import { DomainsIntro } from './domains-intro';

const domainsRoute = getRouteApi(
  '/_studio/projects/$projectId/apps/$partId/domains',
);

/** The owner's own domains for a site. */
export function DomainsView() {
  const { projectId, partId } = domainsRoute.useParams();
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
    <SiteSection aria-label='Domains'>
      <DomainsIntro />
      <AddDomain />
      {domains.length > 0 && (
        <SiteSectionList>
          {domains.map((domain) => (
            <li key={domain.id}>
              <DomainRow domain={domain} published={!!liveReleaseId} />
            </li>
          ))}
        </SiteSectionList>
      )}
    </SiteSection>
  );
}
