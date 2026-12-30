import { useSuspenseQuery } from '@tanstack/react-query';
import { getRouteApi, Link } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { Globe } from 'lucide-react';
import { useProjectPermission } from '../../-hooks/project-access';
import { domainsQueryOptions } from '../../-utils/domains';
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
  const canPublish = useProjectPermission('workspace.publishSite');
  const { domains, hasAddress, isLive } = useSuspenseQuery(
    domainsQueryOptions(projectId, partId),
  ).data;

  if (!hasAddress) {
    return (
      <PaneEmpty
        icon={<Globe />}
        title={
          canPublish ? 'Publish your site first' : 'This site is not published'
        }
        description='Once it is, you can open it at a domain you own.'
      >
        {canPublish && (
          <Button size='sm' asChild>
            <Link
              to='.'
              search={(previous) => ({ ...previous, panel: 'publish' })}
            >
              Publish
            </Link>
          </Button>
        )}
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
              <DomainRow domain={domain} published={isLive} />
            </li>
          ))}
        </SiteSectionList>
      )}
    </SiteSection>
  );
}
