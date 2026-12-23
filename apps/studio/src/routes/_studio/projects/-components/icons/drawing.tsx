import type { IconDrawing } from '@texivora/kernel';

/**
 * Draws an icon of a pack, whose markup was checked when it was installed.
 * It is decoration unless it has a label.
 */
export function PackIcon({
  icon,
  label,
  className = 'size-5',
}: {
  icon: IconDrawing;
  label?: string | undefined;
  className?: string;
}) {
  return (
    <svg
      viewBox={`0 0 ${icon.width} ${icon.height}`}
      className={className}
      {...(label
        ? { role: 'img', 'aria-label': label }
        : { 'aria-hidden': true })}
      dangerouslySetInnerHTML={{ __html: icon.body }}
    />
  );
}
