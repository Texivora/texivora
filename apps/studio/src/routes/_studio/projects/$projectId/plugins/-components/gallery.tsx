import type { PluginSectionProps } from '@texivora/plugin-sdk-react';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { PackIcon } from '../../../-components/icons/drawing';
import type { ListedPlugin } from '../../../-utils/plugins';
import { PluginCardIcons, PluginIconGrid, PluginIconTile } from './layout';
import { PluginSection } from './section';

/** Icons in a row on a card, and with their names on the plugin's page. */
export function PluginGallery({
  section,
  plugin,
  preview,
}: PluginSectionProps<'gallery', ListedPlugin>) {
  const { drawings, drawingsLoading } = plugin;
  const items = section.items.flatMap(({ icon, label }) => {
    const drawing = drawings[icon];

    return drawing || drawingsLoading ? [{ icon, label, drawing }] : [];
  });

  if (preview) {
    return (
      <PluginCardIcons>
        {items.map(({ icon, drawing }) =>
          drawing ? (
            <PackIcon key={icon} icon={drawing} />
          ) : (
            <Skeleton key={icon} className='size-5 rounded-sm' />
          ),
        )}
      </PluginCardIcons>
    );
  }

  if (items.length === 0) {
    return null;
  }

  return (
    <PluginSection title={section.title}>
      <PluginIconGrid>
        {items.map(({ icon, label, drawing }) => (
          <PluginIconTile key={icon}>
            {drawing ? (
              <PackIcon icon={drawing} className='size-7' />
            ) : (
              <Skeleton className='size-7' />
            )}
            <span className='max-w-full truncate text-xs text-muted-foreground'>
              {label}
            </span>
          </PluginIconTile>
        ))}
      </PluginIconGrid>
    </PluginSection>
  );
}
