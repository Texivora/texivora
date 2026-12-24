import type { ProjectPlugin } from '../../-utils/plugins';
import { PackIcon } from '../icons/drawing';

/** Some of the icons a plugin brings, and what to know before using them. */
export function PluginIconPack({
  pack,
}: {
  pack: NonNullable<ProjectPlugin['iconPack']>;
}) {
  return (
    <section aria-label='Icons' className='space-y-3'>
      <h3 className='text-sm font-semibold'>Some of its icons</h3>
      <ul className='grid grid-cols-[repeat(auto-fill,minmax(7rem,1fr))] gap-3'>
        {pack.samples.map((icon) => (
          <li
            key={icon.name}
            className='flex flex-col items-center gap-3 rounded-lg border p-4'
          >
            <PackIcon icon={icon} className='size-7' />
            <span className='max-w-full truncate text-xs text-muted-foreground'>
              {icon.name}
            </span>
          </li>
        ))}
      </ul>
      <p className='text-sm text-muted-foreground'>
        Once installed, find them with the Icon tool in the page editor.
        {pack.brands &&
          ' Logos are trademarks of their owners, who may limit how you use them.'}
      </p>
    </section>
  );
}
