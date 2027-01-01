import { getRouteApi, Link, useParams } from '@tanstack/react-router';
import { Badge } from '@texivora/ui/components/badge';
import { cn } from '@texivora/ui/lib/utils';
import { Check } from 'lucide-react';
import {
  isPluginAt,
  type ListedPlugin,
  pluginAddress,
} from '../../../-utils/plugins';
import { useCatalogView } from '../-hooks/catalog-view';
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
import { PluginInstalledBadge } from './installed-badge';
import { PluginCardContent, PluginCardFrame, PluginCardHeader } from './layout';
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
  const { category: selected } = useCatalogView();
  const row = usePluginPanelOpen();
  const listed = { ...plugin, ...useSampleDrawings(plugin) };
  const { name, description, category, installation, offered, sections } =
    plugin;
  const open = isPluginAt(plugin, pluginId);
  // What is under a title explains the plugin, for whoever opens it.
  const facts = sections.flatMap((section) =>
    section.type === 'facts' && !section.title ? section.items : [],
  );

  return (
    <PluginMenu plugin={plugin}>
      <PluginCardFrame
        layout
        aria-label={name}
        className={cn(
          'transition-colors hover:bg-accent/50',
          open && 'border-primary bg-accent',
        )}
      >
        <PluginCardContent layout='position'>
          <PluginCardHeader>
            <PluginIcon plugin={listed} />
            <Link
              from='/projects/$projectId/plugins'
              to='/projects/$projectId/plugins/$pluginId'
              params={{ projectId, pluginId: pluginAddress(plugin) }}
              search={(previous) => ({ ...previous, browse: selected })}
              // The whole card opens the plugin.
              className='min-w-0 truncate rounded-sm text-sm font-semibold outline-none after:absolute after:inset-0 after:rounded-xl focus-visible:after:ring-[3px] focus-visible:after:ring-ring/50'
            >
              {name}
            </Link>
            {!row && <Badge variant='outline'>{category}</Badge>}
            {!row && <PluginInstalledBadge plugin={plugin} />}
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
          </PluginCardHeader>
          {!row && (
            <>
              {/*
               * One line, so that every card is as high as its skeleton. It can
               * be installed from here, so a long license still shows in full,
               * below the description.
               */}
              <p className='flex flex-wrap gap-x-1 text-sm text-muted-foreground'>
                <span className='max-w-max flex-[1_1_8rem] truncate'>
                  {description}
                </span>
                {facts.map(({ label, value }) => (
                  <span key={label} className='max-w-full'>
                    {label}: {value}.
                  </span>
                ))}
              </p>
              <PluginPreview plugin={listed} />
            </>
          )}
          {!open && <PluginInstallError plugin={plugin} />}
        </PluginCardContent>
      </PluginCardFrame>
    </PluginMenu>
  );
}
