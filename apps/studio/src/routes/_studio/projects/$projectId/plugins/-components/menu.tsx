import { useQueryClient } from '@tanstack/react-query';
import { getRouteApi, Link, useRouter } from '@tanstack/react-router';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from '@texivora/ui/components/context-menu';
import {
  Check,
  Download,
  ExternalLink,
  Layers,
  PackageMinus,
  PanelRightOpen,
  Pencil,
  Shapes,
  SquareArrowOutUpRight,
  Trash2,
  X,
} from 'lucide-react';
import { type ReactElement, type ReactNode, useState } from 'react';
import { NewTabLink } from '../../../../-components/tabs/new-tab-link';
import { useProjectPermission } from '../../../-hooks/project-access';
import { startInstall } from '../../../-utils/plugin-installs';
import {
  type ListedPlugin,
  type PluginEdit,
  pluginAddress,
} from '../../../-utils/plugins';
import { useCatalogView } from '../-hooks/catalog-view';
import {
  useCanRemove,
  useDeletePlugin,
  useInstallForWorkspace,
  useRemovePlugin,
} from '../-hooks/plugin-changes';
import { usePluginInstall } from '../-hooks/plugin-install';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** What can be done with a plugin, on a right-click of its card. */
export function PluginMenu({
  plugin,
  children,
}: {
  plugin: ListedPlugin;
  children: ReactElement;
}) {
  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{children}</ContextMenuTrigger>
      <ContextMenuContent>
        <OpenItems plugin={plugin} />
        <InstallItem plugin={plugin} />
        <OwnerItems plugin={plugin} />
      </ContextMenuContent>
    </ContextMenu>
  );
}

/** Opens the plugin, with what its owner changes about it if `edit` says so. */
function PluginLink({
  plugin,
  edit,
  ...props
}: {
  plugin: ListedPlugin;
  edit?: PluginEdit;
  children: ReactNode;
}) {
  const { projectId } = projectRoute.useParams();
  const { category: selected } = useCatalogView();

  return (
    <Link
      from='/projects/$projectId/plugins'
      to='/projects/$projectId/plugins/$pluginId'
      params={{ projectId, pluginId: pluginAddress(plugin) }}
      search={(previous) => ({ ...previous, browse: selected, edit })}
      {...props}
    />
  );
}

function OpenItems({ plugin }: { plugin: ListedPlugin }) {
  const { projectId } = projectRoute.useParams();
  const router = useRouter();
  const { href } = router.buildLocation({
    to: '/projects/$projectId/plugins/$pluginId',
    params: { projectId, pluginId: pluginAddress(plugin) },
  });

  return (
    <>
      <ContextMenuItem asChild className='cursor-pointer'>
        <PluginLink plugin={plugin}>
          <PanelRightOpen />
          Open
        </PluginLink>
      </ContextMenuItem>
      <ContextMenuItem asChild className='cursor-pointer'>
        <NewTabLink href={href}>
          <SquareArrowOutUpRight />
          Open in new tab
        </NewTabLink>
      </ContextMenuItem>
      {plugin.sources.map(({ id, label, url }) => (
        <ContextMenuItem key={id} asChild className='cursor-pointer'>
          <a href={url} target='_blank' rel='noreferrer'>
            <ExternalLink />
            {label}
          </a>
        </ContextMenuItem>
      ))}
    </>
  );
}

/** Installs the plugin, stops that, or removes it: whichever it can be. */
function InstallItem({ plugin }: { plugin: ListedPlugin }) {
  const { projectId } = projectRoute.useParams();
  const canDesign = useProjectPermission('workspace.installPlugins');
  const client = useQueryClient();
  const install = usePluginInstall(plugin);
  const remove = useRemovePlugin(plugin);
  const canRemove = useCanRemove(plugin);
  const everywhere = useInstallForWorkspace(plugin);
  const { installation, offered } = plugin;
  const canInstall = canDesign && offered && !installation;

  if (install?.status === 'running') {
    return (
      install.cancel && (
        <>
          <ContextMenuSeparator />
          <ContextMenuItem className='cursor-pointer' onSelect={install.cancel}>
            <X />
            Cancel installing
          </ContextMenuItem>
        </>
      )
    );
  }

  if (!canInstall && !canRemove && !everywhere.canInstall) {
    return null;
  }

  return (
    <>
      <ContextMenuSeparator />
      {canInstall && (
        <ContextMenuItem
          className='cursor-pointer'
          onSelect={() => void startInstall(client, projectId, plugin)}
        >
          <Download />
          Install
        </ContextMenuItem>
      )}
      {everywhere.canInstall && (
        <ContextMenuItem
          className='cursor-pointer'
          disabled={everywhere.isPending}
          onSelect={everywhere.install}
        >
          <Layers />
          Install in all projects
        </ContextMenuItem>
      )}
      {canRemove && installation && (
        <ContextMenuItem
          className='cursor-pointer'
          disabled={remove.isPending}
          onSelect={() =>
            remove.mutate({
              data: { projectId, installationId: installation.id },
            })
          }
        >
          <PackageMinus />
          {installation.forWorkspace ? 'Remove from all projects' : 'Remove'}
        </ContextMenuItem>
      )}
    </>
  );
}

/** What the workspace's owner can change about a plugin it added. */
function OwnerItems({ plugin }: { plugin: ListedPlugin }) {
  const [confirming, setConfirming] = useState(false);
  const deletion = useDeletePlugin(plugin);
  const { editable, installation } = plugin;

  if (!editable) {
    return null;
  }

  return (
    <>
      <ContextMenuSeparator />
      <ContextMenuItem asChild className='cursor-pointer'>
        <PluginLink plugin={plugin} edit='details'>
          <Pencil />
          Edit
        </PluginLink>
      </ContextMenuItem>
      {/* An open pack stays as its makers published it. */}
      {!plugin.origin && (
        <ContextMenuItem asChild className='cursor-pointer'>
          <PluginLink plugin={plugin} edit='icons'>
            <Shapes />
            Change icons
          </PluginLink>
        </ContextMenuItem>
      )}
      {!installation && (
        <>
          <ContextMenuSeparator />
          <ContextMenuItem
            variant='destructive'
            className='cursor-pointer'
            disabled={deletion.isPending}
            onSelect={(event) => {
              if (!confirming) {
                // The menu stays open for the second, confirming choice.
                event.preventDefault();
                setConfirming(true);

                return;
              }

              deletion.mutate(plugin.id);
            }}
          >
            {confirming ? <Check /> : <Trash2 />}
            {confirming ? 'Delete from the workspace' : 'Delete'}
          </ContextMenuItem>
        </>
      )}
    </>
  );
}
