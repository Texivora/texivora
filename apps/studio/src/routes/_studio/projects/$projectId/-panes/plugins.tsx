import { useSuspenseQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { Puzzle } from 'lucide-react';
import { PluginCard } from '../../-components/plugins/card';
import { useProjectPermission } from '../../-hooks/project-access';
import { pluginsQueryOptions } from '../../-utils/plugins';
import {
  defineResourceLayout,
  errorState,
  loadingState,
  PaneEmpty,
  paneState,
} from '../-layout';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** The catalog for designers; others see only what the project has. */
const pluginsState = paneState.createRenderState({
  state: 'default',
  render: function PluginsPage(props, { composables }) {
    const { projectId } = projectRoute.useParams();
    const { data } = useSuspenseQuery(pluginsQueryOptions(projectId));
    const canDesign = useProjectPermission('design');
    const plugins = canDesign ? data : data.filter((item) => item.installation);

    return (
      <composables.Ref {...props}>
        {plugins.length ? (
          <div
            role='list'
            aria-label='Plugins'
            className='grid content-start gap-4 p-4 @3xl/pane:grid-cols-2'
          >
            {plugins.map((plugin) => (
              <PluginCard key={plugin.id} plugin={plugin} />
            ))}
          </div>
        ) : (
          <PaneEmpty
            icon={<Puzzle />}
            title='No plugins'
            description='The project’s owners have not installed any plugins.'
          />
        )}
      </composables.Ref>
    );
  },
});

const { createResourceLayout } = defineResourceLayout({
  render: {
    ...pluginsState,
    ...loadingState,
    ...errorState,
  },
});

export const PluginsPane = createResourceLayout({
  hostedBy: 'projects',
  resource: 'plugins',
  name: 'PluginsPane',
  title: 'Plugins',
  subject: 'the plugins',
});
