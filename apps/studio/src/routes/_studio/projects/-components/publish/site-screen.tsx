import { useQuery } from '@tanstack/react-query';
import type { FeaturePlugin } from '@texivora/plugin-sdk';
import { PluginView } from '@texivora/plugin-sdk-react';
import type { SiteScreenProps } from '@texivora/workspace-plugin';
import type { ReactNode } from 'react';
import { builtInId } from '../../../../../lib/plugins';
import { useOpenProject } from '../../-hooks/project-access';
import { useSiteAddress } from '../../-hooks/site-address';
import { useSiteApp } from '../../-hooks/site-app';
import { useSiteScreens } from '../../-hooks/site-screens';
import { pageQueryOptions, pagesQueryOptions } from '../../-utils/pages';
import { useProjectImages } from '../assets/project-images';
import { ProjectPaneSkeleton } from '../pane-skeleton';
import { PluginIsOff } from '../plugin-screen';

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

/** What a plugin keeps about the page that a site opens with. */
function useHome(
  projectId: string,
  partId: string,
  plugin: FeaturePlugin | undefined,
) {
  const pages = useQuery(pagesQueryOptions(projectId, partId));
  const homeId = pages.data?.find(({ isHome }) => isHome)?.id;
  const { data: page } = useQuery({
    ...pageQueryOptions(projectId, partId, homeId ?? ''),
    enabled: homeId !== undefined,
  });
  const key = plugin && builtInId(plugin);

  return page && key
    ? { name: page.name, values: page.document.settings?.[key] ?? {} }
    : undefined;
}

/** The screen of a site that a plugin draws, also in what Publish opens. */
export function SiteScreen({
  screen,
  loading = <ContentSkeleton />,
}: {
  screen: string;
  /** Shows until its plugin has loaded, which then has its own. */
  loading?: ReactNode;
}) {
  const { projectId, partId } = useSiteApp();
  const project = useOpenProject();
  const shown = useSiteScreens(projectId).find(({ key }) => key === screen);
  const address = useSiteAddress(projectId, partId);
  const images = useProjectImages(projectId);
  const home = useHome(projectId, partId, shown?.plugin);

  if (!project) {
    return null;
  }

  if (!shown) {
    return <PluginIsOff />;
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
            home,
            ...images,
          } satisfies SiteScreenProps
        }
        loading={loading}
        failed={
          <p role='alert' className='p-4'>
            This screen can’t be shown right now.
          </p>
        }
      />
    </section>
  );
}
