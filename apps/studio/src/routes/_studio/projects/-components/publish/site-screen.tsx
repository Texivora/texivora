import { getRouteApi } from '@tanstack/react-router';
import { PluginView } from '@texivora/plugin-sdk-react';
import type { SiteScreenProps } from '@texivora/workspace-plugin';
import { useOpenProject } from '../../-hooks/project-access';
import { useSiteAddress } from '../../-hooks/site-address';
import { useSiteScreens } from '../../-hooks/site-screens';
import { useProjectImages } from '../assets/project-images';
import { ProjectPaneSkeleton } from '../pane-skeleton';
import { PluginIsOff } from '../plugin-screen';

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

/** The screen of a site that a plugin draws. */
export function SiteScreen() {
  const { projectId, partId, screen } = screenRoute.useParams();
  const project = useOpenProject();
  const shown = useSiteScreens(projectId).find(({ key }) => key === screen);
  const address = useSiteAddress(projectId, partId);
  const images = useProjectImages(projectId);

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
            ...images,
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
