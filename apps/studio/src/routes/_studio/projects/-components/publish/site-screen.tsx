import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { PluginView } from '@texivora/plugin-sdk-react';
import type { SiteScreenProps } from '@texivora/workspace-plugin';
import { type ReactNode, useState } from 'react';
import {
  useOpenProject,
  useProjectPermission,
} from '../../-hooks/project-access';
import { useSiteScreens } from '../../-hooks/site-screens';
import { assetUrl } from '../../-utils/asset-files';
import { releasesQueryOptions, siteUrl } from '../../-utils/releases';
import { AssetPicker } from '../assets/picker';
import { ProjectPaneSkeleton } from '../pane-skeleton';

const screenRoute = getRouteApi(
  '/_studio/projects/$projectId/apps/$partId/site/$screen',
);

/** The whole screen is up to its plugin, so nothing of it shows before that. */
function ContentSkeleton() {
  return <div aria-hidden='true' className='flex-1' />;
}

export function SiteScreenSkeleton() {
  return (
    <ProjectPaneSkeleton label='site'>
      <ContentSkeleton />
    </ProjectPaneSkeleton>
  );
}

/** Opens the project's images from a button that a plugin draws. */
function ImagePicker({
  onPick,
  children,
}: {
  onPick: (assetId: string) => void;
  children: ReactNode;
}) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <AssetPicker
      open={isOpen}
      onOpenChange={setIsOpen}
      onPick={({ assetId }) => {
        onPick(assetId);
        setIsOpen(false);
      }}
    >
      {children}
    </AssetPicker>
  );
}

/** Where a site opens, for people who can publish it. */
function useSiteAddress(projectId: string, partId: string) {
  const canPublish = useProjectPermission('workspace.publishSite');
  const { data: site } = useQuery({
    ...releasesQueryOptions(projectId, partId),
    enabled: canPublish,
  });

  return site?.sitesUrl && site.siteSlug
    ? new URL(siteUrl(site.sitesUrl, site.siteSlug)).host
    : null;
}

/** The screen of a site that a plugin draws. */
export function SiteScreen() {
  const { projectId, partId, screen } = screenRoute.useParams();
  const project = useOpenProject();
  const shown = useSiteScreens(projectId).find(({ key }) => key === screen);
  const address = useSiteAddress(projectId, partId);

  if (!project || !shown) {
    return null;
  }

  const { plugin, value } = shown;

  return (
    <section
      aria-label={value.title}
      className='flex min-h-0 flex-1 flex-col text-sm'
    >
      <PluginView
        // Another site has its own values, so nothing of this one stays.
        key={partId}
        plugin={plugin}
        view={value.view}
        props={
          {
            projectId,
            appId: partId,
            siteName: project.name,
            siteDescription: project.description,
            address,
            imageUrl: (assetId) => assetUrl(projectId, assetId),
            imagePicker: (options) => <ImagePicker {...options} />,
          } satisfies SiteScreenProps
        }
        loading={<ContentSkeleton />}
        failed={
          <p role='alert' className='p-4'>
            This screen can’t be shown right now.
          </p>
        }
      />
    </section>
  );
}
