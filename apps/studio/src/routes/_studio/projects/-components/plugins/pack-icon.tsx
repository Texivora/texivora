import type { ProjectPlugin } from '../../-utils/plugins';

/** Draws an icon whose markup was checked against the drawing allow-list. */
export function PackIcon({
  icon,
}: {
  icon: NonNullable<ProjectPlugin['iconPack']>['samples'][number];
}) {
  return (
    <svg
      viewBox={`0 0 ${icon.width} ${icon.height}`}
      aria-hidden='true'
      className='size-5'
      dangerouslySetInnerHTML={{ __html: icon.body }}
    />
  );
}
