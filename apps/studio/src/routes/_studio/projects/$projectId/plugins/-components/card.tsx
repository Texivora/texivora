import { getRouteApi, Link, useParams } from '@tanstack/react-router';
import { Badge } from '@texivora/ui/components/badge';
import { cn } from '@texivora/ui/lib/utils';
import { Check } from 'lucide-react';
import { motion } from 'motion/react';
import {
  isPluginAt,
  type ListedPlugin,
  pluginAddress,
  pluginFacts,
} from '../../../-utils/plugins';
import {
  usePluginPanelOpen,
  useSampleDrawings,
} from '../-hooks/project-plugins';
import { PluginIcon } from './icon';
import {
  PluginInstallControl,
  PluginInstallError,
  PluginInstallProgress,
} from './install-control';
import { PluginMenu } from './menu';
import { PluginPreview } from './renderer';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/**
 * A plugin that opens in full when clicked: a card in the grid, and a row
 * once the list is beside an open plugin.
 */
export function PluginCard({ plugin }: { plugin: ListedPlugin }) {
  const { projectId } = projectRoute.useParams();
  const { pluginId } = useParams({ strict: false });
  const row = usePluginPanelOpen();
  const drawings = useSampleDrawings(plugin);
  const { name, description, category, installation, offered } = plugin;
  const open = isPluginAt(plugin, pluginId);
  const facts = pluginFacts(plugin);
  const listed = { ...plugin, drawings };

  return (
    <PluginMenu plugin={plugin}>
      <motion.li
        layout
        aria-label={name}
        // Kept here, so that it is not stretched while the card changes size.
        style={{ borderRadius: 12 }}
        className={cn(
          'relative border bg-card text-card-foreground transition-colors hover:bg-accent/50',
          row ? 'p-3' : 'p-5 shadow-sm',
          open && 'border-primary bg-accent',
        )}
      >
        <motion.div layout='position' className='flex flex-col gap-3'>
          <div className='flex min-h-8 items-center gap-2'>
            <PluginIcon plugin={listed} />
            <Link
              from='/projects/$projectId/plugins'
              to='/projects/$projectId/plugins/$pluginId'
              params={{ projectId, pluginId: pluginAddress(plugin) }}
              search={(previous) => previous}
              // The whole card opens the plugin.
              className='min-w-0 truncate rounded-sm text-sm font-semibold outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-[3px] focus-visible:after:ring-ring/50'
            >
              {name}
            </Link>
            {!row && <Badge variant='outline'>{category}</Badge>}
            {installation && !row && (
              <Badge variant='secondary'>Installed</Badge>
            )}
            {/* A row has little room, which its name needs more. */}
            {installation && row && (
              <Check
                role='img'
                aria-label='Installed'
                className='size-4 shrink-0 text-muted-foreground'
              />
            )}
            {!offered && !row && (
              <Badge variant='outline'>Other projects only</Badge>
            )}
            {/* An open plugin shows its own. */}
            {!open && (
              <div className='ml-auto'>
                {row ? (
                  <PluginInstallProgress plugin={plugin} />
                ) : (
                  <PluginInstallControl plugin={plugin} />
                )}
              </div>
            )}
          </div>
          {!row && (
            <>
              <p className='text-sm text-muted-foreground'>
                {/* It can be installed from here, so its license has to show. */}
                {[
                  description,
                  ...facts.map(({ label, value }) => `${label}: ${value}.`),
                ].join(' ')}
              </p>
              <PluginPreview plugin={listed} />
            </>
          )}
          {!open && <PluginInstallError plugin={plugin} />}
        </motion.div>
      </motion.li>
    </PluginMenu>
  );
}
