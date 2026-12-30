import { useSuspenseQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { domainsQueryOptions } from '../../-utils/domains';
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
  const { domains, isLive } = useSuspenseQuery(
    domainsQueryOptions(projectId, partId),
  ).data;

  return (
    <SiteSection aria-label='Domains'>
      <DomainsIntro published={isLive} />
      <AddDomain />
      {domains.length > 0 && (
        <SiteSectionList>
          {domains.map((domain) => (
            <li key={domain.id}>
              <DomainRow domain={domain} published={isLive} />
            </li>
          ))}
        </SiteSectionList>
      )}
    </SiteSection>
  );
}
