import { useMutation } from '@tanstack/react-query';
import { getRouteApi, notFound } from '@tanstack/react-router';
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from '@texivora/ui/components/alert';
import { Badge } from '@texivora/ui/components/badge';
import { TriangleAlert } from 'lucide-react';
import { useProjectPermission } from '../../../../../../-hooks/project-access';
import { removePluginMutationOptions } from '../../../../../../-utils/plugins';
import { PluginDeleteButton } from '../../../../-components/delete-button';
import { EditPlugin } from '../../../../-components/edit-plugin';
import { PluginIcon } from '../../../../-components/icon';
import { ChangeIcons } from '../../../../-components/icon-packs/change-icons';
import { PluginInstallButton } from '../../../../-components/install-button';
import { PluginInstallState } from '../../../../-components/install-state';
import { PluginRemoveButton } from '../../../../-components/remove-button';
import { PluginPage, PluginSources } from '../../../../-components/renderer';
import { useProjectPlugins } from '../../../../-hooks/project-plugins';
import { detailFrame } from './frame';

const pluginRoute = getRouteApi(
  '/_studio/projects/$projectId/plugins/$pluginId',
);

/** Everything about one plugin, with the way to install or remove it. */
export const detailState = detailFrame.createRenderState({
  state: 'Detail',
  render: function PluginDetailPage(props, { composables }) {
    const { projectId, pluginId } = pluginRoute.useParams();
    const canDesign = useProjectPermission('design');
    const plugin = useProjectPlugins().find(({ id }) => id === pluginId);
    const remove = useMutation(removePluginMutationOptions(projectId));

    // The route's loader found it, so it has been removed since.
    if (!plugin) {
      throw notFound({ routeId: pluginRoute.id });
    }

    const {
      name,
      description,
      category,
      version,
      sources,
      installation,
      offered,
      editable,
    } = plugin;

    return (
      <composables.Ref
        {...props}
        icon={
          <PluginIcon plugin={plugin} className='size-14 rounded-xl text-xl' />
        }
        heading={name}
        badges={
          <>
            <Badge variant='outline'>{category}</Badge>
            {installation && <Badge variant='secondary'>Installed</Badge>}
            {!offered && <Badge variant='outline'>Other projects only</Badge>}
          </>
        }
        description={description}
        version={installation?.version ?? version}
        sources={sources.length > 0 && <PluginSources plugin={plugin} />}
        buttons={
          <>
            <EditPlugin plugin={plugin} />
            <ChangeIcons plugin={plugin} />
            {canDesign && offered && !installation && (
              <PluginInstallButton plugin={plugin} />
            )}
            {editable && !installation && (
              <PluginDeleteButton plugin={plugin} />
            )}
            {canDesign && installation && (
              <PluginRemoveButton
                name={name}
                pending={remove.isPending}
                onClick={() =>
                  remove.mutate({
                    data: { projectId, installationId: installation.id },
                  })
                }
              />
            )}
          </>
        }
      >
        <PluginInstallState plugin={plugin} />
        {remove.isError && (
          <Alert variant='destructive'>
            <TriangleAlert />
            <AlertTitle>{name} was not removed</AlertTitle>
            <AlertDescription>{remove.error.message}</AlertDescription>
          </Alert>
        )}
        <PluginPage plugin={plugin} />
      </composables.Ref>
    );
  },
});
