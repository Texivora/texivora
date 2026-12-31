import { useProjectPermission } from '../../-hooks/project-access';
import { usePublishSite } from '../../-hooks/publish-site';
import {
  hasUnpublishedChanges,
  type SiteReleases,
  siteUrl,
} from '../../-utils/releases';
import { ChangeAddress } from './change-address';
import { PublishChanges } from './publish-changes';
import { PublishForm } from './publish-form';
import { SiteAddress } from './site-address';

function liveStatus(changed: boolean) {
  return changed
    ? 'Saved changes are not published yet.'
    : 'The live site matches your saved pages.';
}

/** The site's address, and publishing it for the first time or again. */
export function SitePublishing({
  projectName,
  partId,
  site,
  saved,
  domain,
}: {
  projectName: string;
  partId: string;
  site: SiteReleases;
  /** The pages and theme as they are now, which publishing would show. */
  saved: Parameters<typeof hasUnpublishedChanges>[0];
  /** The site's own domain, where it has one. */
  domain: string | undefined;
}) {
  const publish = usePublishSite(partId);
  const canMove = useProjectPermission('workspace.setSiteAddress');
  const { live, siteSlug: address, sitesUrl } = site;

  if (!sitesUrl) {
    return null;
  }

  const changed =
    !live ||
    site.variablesChanged ||
    site.headChanged ||
    site.fontsChanged ||
    hasUnpublishedChanges(saved, live);

  return (
    <>
      {address && (
        <SiteAddress
          url={domain ? `https://${domain}` : siteUrl(sitesUrl, address)}
          live={!!site.liveReleaseId}
        >
          {canMove && (
            <ChangeAddress
              partId={partId}
              address={address}
              sitesUrl={sitesUrl}
            />
          )}
        </SiteAddress>
      )}
      {/* It is there before the site is live, as screen readers only tell what
          changes in it. */}
      <p role='status' className='text-xs text-muted-foreground empty:sr-only'>
        {site.liveReleaseId && liveStatus(changed)}
      </p>
      {site.liveReleaseId ? (
        <PublishChanges
          partId={partId}
          changed={changed}
          autoPublish={site.autoPublish}
        />
      ) : (
        <PublishForm
          projectName={projectName}
          address={address}
          sitesUrl={sitesUrl}
          pending={publish.isPending}
          onPublish={publish.mutateAsync}
        />
      )}
    </>
  );
}
