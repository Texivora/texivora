import { useMemo } from 'react';
import { PackIcon } from '../../../-components/icons/drawing';
import { packDrawings, type SvgPack } from '../../../-utils/svg-files';

/** How many icons and files are shown of a pack that can have thousands. */
const shownIcons = 60;
const shownFiles = 20;

/** What the icons will look like. */
export function SvgPackPreview({
  pack,
  textColor,
}: {
  pack: SvgPack;
  textColor: boolean;
}) {
  const icons = useMemo(
    () =>
      Object.entries(
        packDrawings(
          { ...pack, icons: pack.icons.slice(0, shownIcons) },
          textColor,
        ),
      ),
    [pack, textColor],
  );
  const { length } = pack.icons;

  return (
    <section className='space-y-2'>
      <h3 className='text-sm font-medium'>
        {length === 1 ? '1 icon' : `${length.toLocaleString()} icons`}
        {length > shownIcons && (
          <span className='font-normal text-muted-foreground'>
            , here are the first {shownIcons}
          </span>
        )}
      </h3>
      <ul className='flex flex-wrap gap-3 rounded-lg border p-3'>
        {icons.map(([name, icon]) => (
          <li key={name} title={name}>
            <PackIcon icon={icon} label={name} className='size-6' />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The files that can't become icons, and why. */
export function LeftOutFiles({ files }: { files: SvgPack['leftOut'] }) {
  if (files.length === 0) {
    return null;
  }

  return (
    <details className='text-sm'>
      <summary className='cursor-pointer'>
        {files.length === 1
          ? '1 file is left out'
          : `${files.length.toLocaleString()} files are left out`}
      </summary>
      <ul className='mt-2 space-y-1 text-xs text-muted-foreground'>
        {files.slice(0, shownFiles).map(({ path, reason }) => (
          <li key={path}>
            <span className='text-foreground'>{path}</span>: {reason}
          </li>
        ))}
        {files.length > shownFiles && (
          <li>And {(files.length - shownFiles).toLocaleString()} more.</li>
        )}
      </ul>
    </details>
  );
}
