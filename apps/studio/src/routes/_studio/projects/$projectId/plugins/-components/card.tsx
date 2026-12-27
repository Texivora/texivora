import { getRouteApi, Link, useParams } from '@tanstack/react-router';
import { Badge } from '@texivora/ui/components/badge';
import { cn } from '@texivora/ui/lib/utils';
import { motion } from 'motion/react';
import { useProjectPermission } from '../../../-hooks/project-access';
import type { ProjectPlugin } from '../../../-utils/plugins';
import { PluginIcon } from './icon';
import { PluginInstallButton } from './install-button';
import { PluginInstallState } from './install-state';
import { PluginPreview } from './renderer';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/**
 * A plugin that opens in full when clicked: a card in the grid, and a row
 * once the list is beside an open plugin.
 */
export function PluginCard({ plugin }: { plugin: ProjectPlugin }) {
  const { projectId } = projectRoute.useParams();
  const { pluginId } = useParams({ strict: false });
  const canDesign = useProjectPermission('design');
  const { id, name, description, category, installation, offered } = plugin;
  const row = pluginId !== undefined;

  return (
    <motion.li
      layout
      aria-label={name}
      // Kept here, so that it is not stretched while the card changes size.
      style={{ borderRadius: 12 }}
      className={cn(
        'relative border bg-card text-card-foreground transition-colors hover:bg-accent/50',
        row ? 'p-3' : 'p-5 shadow-sm',
        pluginId === id && 'border-primary bg-accent',
      )}
    >
      <motion.div layout='position' className='flex flex-col gap-3'>
        <div className='flex min-h-8 items-center gap-2'>
          <PluginIcon plugin={plugin} />
          <Link
            from='/projects/$projectId/plugins'
            to='/projects/$projectId/plugins/$pluginId'
            params={{ projectId, pluginId: id }}
            search={(previous) => previous}
            // The whole card opens the plugin.
            className='min-w-0 truncate rounded-sm text-sm font-semibold outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-[3px] focus-visible:after:ring-ring/50'
          >
            {name}
          </Link>
          {!row && <Badge variant='outline'>{category}</Badge>}
          {installation && <Badge variant='secondary'>Installed</Badge>}
          {!offered && !row && (
            <Badge variant='outline'>Other projects only</Badge>
          )}
          {canDesign && offered && !installation && !row && (
            <div className='ml-auto'>
              <PluginInstallButton plugin={plugin} />
            </div>
          )}
        </div>
        {!row && <p className='text-sm text-muted-foreground'>{description}</p>}
        {!row && <PluginPreview plugin={plugin} />}
        {/* An open plugin shows its own. */}
        {pluginId !== id && <PluginInstallState plugin={plugin} />}
      </motion.div>
    </motion.li>
  );
}
