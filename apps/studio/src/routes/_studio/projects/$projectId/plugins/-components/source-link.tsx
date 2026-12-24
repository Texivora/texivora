import type { PluginSourceProps } from '@texivora/plugin-sdk-react';
import type { ProjectPlugin } from '../../../-utils/plugins';

/** A link to a place that has more about the plugin, such as its website. */
export function PluginSourceLink({
  source: { iconUrl, label, url },
}: PluginSourceProps<ProjectPlugin>) {
  return (
    <a
      href={url}
      target='_blank'
      rel='noreferrer'
      className='inline-flex items-center gap-1.5 underline-offset-2 hover:text-foreground hover:underline'
    >
      {iconUrl && (
        // On white, because its colors are made for that.
        <img src={iconUrl} alt='' className='size-4 rounded-sm bg-white p-px' />
      )}
      {label}
    </a>
  );
}
