import { useQueryClient } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { Progress } from '@texivora/ui/components/progress';
import { X } from 'lucide-react';
import { useProjectPermission } from '../../../-hooks/project-access';
import { startInstall } from '../../../-utils/plugin-installs';
import type { ListedPlugin } from '../../../-utils/plugins';
import { usePluginInstall } from '../-hooks/plugin-install';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** Installs the plugin. While that is under way, `PluginInstallProgress` shows. */
export function PluginInstallControl({ plugin }: { plugin: ListedPlugin }) {
  const { projectId } = projectRoute.useParams();
  const canDesign = useProjectPermission('workspace.installPlugins');
  const client = useQueryClient();
  const install = usePluginInstall(plugin);
  const { name, offered, installation } = plugin;

  if (install?.status === 'running') {
    return <PluginInstallProgress plugin={plugin} />;
  }

  if (!canDesign || !offered || installation) {
    return null;
  }

  return (
    <Button
      size='sm'
      aria-label={`Install ${name}`}
      // Above the link that covers a card.
      className='relative cursor-pointer'
      onClick={() => void startInstall(client, projectId, plugin)}
    >
      {install ? 'Try again' : 'Install'}
    </Button>
  );
}

/** How far the install is, with the way to stop it. */
export function PluginInstallProgress({ plugin }: { plugin: ListedPlugin }) {
  const install = usePluginInstall(plugin);

  if (install?.status !== 'running') {
    return null;
  }

  const { percent, cancel } = install;

  return (
    <div className='relative flex h-8 shrink-0 items-center gap-2'>
      <Progress
        value={percent}
        aria-label={`Installing ${plugin.name}`}
        className='w-16'
      />
      {percent !== null && (
        <span className='w-8 text-right text-xs text-muted-foreground tabular-nums'>
          {percent}%
        </span>
      )}
      {cancel && (
        <Button
          size='icon-xs'
          variant='ghost'
          aria-label={`Cancel installing ${plugin.name}`}
          className='cursor-pointer'
          onClick={cancel}
        >
          <X />
        </Button>
      )}
    </div>
  );
}

/** Why the plugin could not be installed. */
export function PluginInstallError({ plugin }: { plugin: ListedPlugin }) {
  const install = usePluginInstall(plugin);

  if (install?.status !== 'failed') {
    return null;
  }

  return (
    <p role='alert' className='text-xs text-destructive'>
      It was not installed. {install.message}
    </p>
  );
}
