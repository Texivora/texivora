import { useSelector } from '@tanstack/react-store';
import { editor, type PageSettingsProps } from '@texivora/editor-plugin';
import type { PageSettings as Settings } from '@texivora/kernel';
import { PluginView, useContributions } from '@texivora/plugin-sdk-react';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { builtInId } from '../../../../../lib/plugins';
import { useOpenProject } from '../../-hooks/project-access';
import { useSiteAddress } from '../../-hooks/site-address';
import { useProjectImages } from '../assets/project-images';
import { useEditor } from './form/editor';

function SettingsSkeleton() {
  return (
    <div aria-hidden='true' className='space-y-3'>
      <Skeleton className='h-9 w-full' />
      <Skeleton className='h-20 w-full' />
    </div>
  );
}

/** What plugins let people set of the page. It is saved in the page. */
export function PageSettings({
  isHome,
  path,
}: {
  isHome: boolean;
  /**
   * Where the site will have it, without the slash before it. Pages that show
   * in place of others have no address.
   */
  path: string | undefined;
}) {
  const {
    initialPage: { applicationId: projectId, partId: appId },
    state: { form },
    edits: { source, latest },
  } = useEditor();
  const project = useOpenProject();
  const name = useSelector(form.store, ({ values }) => values.name);
  const host = useSiteAddress(projectId, appId);
  const images = useProjectImages(projectId);
  const contributions = useContributions(editor, 'pageSettings');

  function change(plugin: string, values: Settings[string]) {
    // Choosing an image takes a while, in which the page can change.
    const { document, commit } = latest();
    commit({
      ...document,
      settings: { ...document.settings, [plugin]: values },
    });
  }

  if (!project) {
    return null;
  }

  return contributions.map(({ id, plugin, value }) => {
    const key = builtInId(plugin);

    return (
      key && (
        <section key={id} aria-label={value.title} className='space-y-3 p-4'>
          <h3 className='text-xs font-semibold'>{value.title}</h3>
          <PluginView
            plugin={plugin}
            view={value.view}
            props={
              {
                projectId,
                appId,
                pageName: name,
                isHome,
                siteName: project.name,
                siteDescription: project.description,
                address:
                  path === undefined
                    ? null
                    : host && [host, path].filter(Boolean).join('/'),
                values: source.settings?.[key] ?? {},
                onChange: (values) => change(key, values),
                ...images,
              } satisfies PageSettingsProps
            }
            loading={<SettingsSkeleton />}
            failed={
              <p role='alert' className='text-xs text-muted-foreground'>
                These settings can’t be shown right now.
              </p>
            }
          />
        </section>
      )
    );
  });
}
