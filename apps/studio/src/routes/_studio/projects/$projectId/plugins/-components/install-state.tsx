import { Progress } from '@texivora/ui/components/progress';
import { installProgress, type ProjectPlugin } from '../../../-utils/plugins';

/** How far the plugin's install is, or that it failed. */
export function PluginInstallState({ plugin }: { plugin: ProjectPlugin }) {
  const { name, install, installation } = plugin;

  if (install?.status === 'running') {
    const progress = installProgress(install);

    return (
      <div className='space-y-1.5'>
        <Progress value={progress} aria-label={`Installing ${name}`} />
        <p className='text-xs text-muted-foreground tabular-nums'>
          Installing{progress === null ? '…' : ` · ${progress}%`}
        </p>
      </div>
    );
  }

  if (install?.status === 'failed' && !installation) {
    return (
      <p role='alert' className='text-xs text-destructive'>
        It could not be installed. Nothing was added to the project.
      </p>
    );
  }

  return null;
}
