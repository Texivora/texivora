import { Badge } from '@texivora/ui/components/badge';
import type { ProjectPlugin } from '../../../-utils/plugins';

/** Says that the project has the plugin, and whether every project does. */
export function PluginInstalledBadge({
  plugin: { installation },
}: {
  plugin: Pick<ProjectPlugin, 'installation'>;
}) {
  return (
    installation && (
      <Badge variant='success'>
        {installation.forWorkspace ? 'In all projects' : 'Installed'}
      </Badge>
    )
  );
}
