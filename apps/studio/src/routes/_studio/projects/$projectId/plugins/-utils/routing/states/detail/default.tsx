import { useMutation } from '@tanstack/react-query';
import { getRouteApi, Navigate, notFound } from '@tanstack/react-router';
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from '@texivora/ui/components/alert';
import { Badge } from '@texivora/ui/components/badge';
import { TriangleAlert } from 'lucide-react';
import { useState } from 'react';
import { PaneError } from '../../../../../../-components/pane-boundary';
import { removePluginMutationOptions } from '../../../../../../-utils/plugins';
import { PluginDeleteButton } from '../../../../-components/delete-button';
import { EditPlugin } from '../../../../-components/edit-plugin';
import { PluginIcon } from '../../../../-components/icon';
import { ChangeIcons } from '../../../../-components/icon-packs/change-icons';
import {
  PluginInstallControl,
  PluginInstallError,
} from '../../../../-components/install-control';
import { PluginInstalledBadge } from '../../../../-components/installed-badge';
import { PluginRemoveButton } from '../../../../-components/remove-button';
import { PluginPage, PluginSources } from '../../../../-components/renderer';
import { PluginDetailSkeleton } from '../../../../-components/skeletons';
import { PluginWorkspaceInstallButton } from '../../../../-components/workspace-install-button';
import {
  useOpenPacks,
  useProjectPlugin,
} from '../../../../-hooks/project-plugins';
import { detailFrame } from './frame';

const pluginRoute = getRouteApi(
  '/_studio/projects/$projectId/plugins/$pluginId',
);

/** Everything about one plugin, with the way to install or remove it. */
export const detailState = detailFrame.createRenderState({
  state: 'Detail',
  render: function PluginDetailPage(props, { composables }) {
    const { projectId, pluginId } = pluginRoute.useParams();
    const plugin = useProjectPlugin(pluginId);
    const openPacks = useOpenPacks();
    const remove = useMutation(removePluginMutationOptions());
    const [found, setFound] = useState(Boolean(plugin));

    if (plugin && !found) {
      setFound(true);
    }

    // Some plugins are only there for projects that have them, so removing
    // one also takes away its page.
    if (!plugin && found) {
      return (
        <Navigate
          from='/projects/$projectId/plugins/$pluginId'
          to='/projects/$projectId/plugins'
          params={{ projectId }}
          search={(previous) => previous}
          replace
        />
      );
    }

    if (!plugin && openPacks.isLoading) {
      return <PluginDetailSkeleton />;
    }

    if (!plugin && openPacks.isError) {
      return (
        <composables.Ref {...props}>
          <PaneError
            subject='the plugin'
            onRetry={() => void openPacks.refetch()}
          />
        </composables.Ref>
      );
    }

    if (!plugin) {
      throw notFound({ routeId: pluginRoute.id });
    }

    const {
      name,
      description,
      category,
      version,
      authors,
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
            <PluginInstalledBadge plugin={plugin} />
            {!offered && <Badge variant='outline'>Other projects only</Badge>}
          </>
        }
        description={description}
        version={installation?.version ?? version}
        authors={
          authors.length > 0 &&
          authors.map(({ id, label, name }) => (
            <span key={id}>
              {label} {name}
            </span>
          ))
        }
        sources={sources.length > 0 && <PluginSources plugin={plugin} />}
        buttons={
          <>
            <EditPlugin plugin={plugin} />
            <ChangeIcons plugin={plugin} />
            <PluginWorkspaceInstallButton plugin={plugin} />
            <PluginInstallControl plugin={plugin} />
            {editable && !installation && (
              <PluginDeleteButton plugin={plugin} />
            )}
            {installation && (
              <PluginRemoveButton
                plugin={plugin}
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
        <PluginInstallError plugin={plugin} />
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
