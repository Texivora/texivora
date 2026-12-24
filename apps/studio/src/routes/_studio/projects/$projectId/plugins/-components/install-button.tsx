import { useMutation } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import {
  installPluginMutationOptions,
  type ProjectPlugin,
} from '../../../-utils/plugins';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** Starts installing the plugin, again if the last time failed. */
export function PluginInstallButton({ plugin }: { plugin: ProjectPlugin }) {
  const { projectId } = projectRoute.useParams();
  const { mutate } = useMutation(installPluginMutationOptions(projectId));
  const { id, name, install } = plugin;

  return (
    <Button
      size='sm'
      aria-label={`Install ${name}`}
      disabled={install?.status === 'running'}
      className='relative cursor-pointer'
      onClick={() => mutate({ data: { projectId, pluginId: id } })}
    >
      {install?.status === 'failed' ? 'Try again' : 'Install'}
    </Button>
  );
}
