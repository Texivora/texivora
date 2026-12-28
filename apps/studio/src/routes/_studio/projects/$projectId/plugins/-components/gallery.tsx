import type { PluginSectionProps } from '@texivora/plugin-sdk-react';
import { PackIcon } from '../../../-components/icons/drawing';
import type { ProjectPlugin } from '../../../-utils/plugins';
import { PluginSection } from './section';

/** Icons in a row on a card, and with their names on the plugin's page. */
export function PluginGallery({
  section,
  plugin,
  preview,
}: PluginSectionProps<'gallery', ProjectPlugin>) {
  const items = section.items.flatMap(({ icon, label }) => {
    const drawing = plugin.drawings[icon];

    return drawing ? [{ icon, label, drawing }] : [];
  });

  if (preview) {
    return (
      // As high without them, because they can come later.
      <div className='flex min-h-5 flex-wrap gap-4'>
        {items.map(({ icon, drawing }) => (
          <PackIcon key={icon} icon={drawing} />
        ))}
      </div>
    );
  }

  if (items.length === 0) {
    return null;
  }

  return (
    <PluginSection title={section.title}>
      <ul className='grid grid-cols-[repeat(auto-fill,minmax(7rem,1fr))] gap-3'>
        {items.map(({ icon, label, drawing }) => (
          <li
            key={icon}
            className='flex flex-col items-center gap-3 rounded-lg border p-4'
          >
            <PackIcon icon={drawing} className='size-7' />
            <span className='max-w-full truncate text-xs text-muted-foreground'>
              {label}
            </span>
          </li>
        ))}
      </ul>
    </PluginSection>
  );
}
