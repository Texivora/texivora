import { useSuspenseQuery } from '@tanstack/react-query';
import { useSiteApp } from '../../-hooks/site-app';
import { domainsQueryOptions } from '../../-utils/domains';
import { SiteSection, SiteSectionList } from '../site-section';
import { AddDomain } from './add-domain';
import { DomainRow } from './domain-row';
import { DomainsIntro } from './domains-intro';

/** The owner's own domains for a site, also in what Publish opens. */
export function Domains() {
  const { projectId, partId } = useSiteApp();
  const { domains, isLive } = useSuspenseQuery(
    domainsQueryOptions(projectId, partId),
  ).data;

  return (
    <>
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
    </>
  );
}

export function DomainsView() {
  return (
    <SiteSection aria-label='Domains'>
      <Domains />
    </SiteSection>
  );
}
