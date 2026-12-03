import { cn } from '@texivora/ui/lib/utils';

export function ElementOutline({
  element,
  selected = false,
}: {
  element: Element;
  selected?: boolean;
}) {
  const rect = element.getBoundingClientRect();

  return (
    <div
      data-feedback-ui
      data-feedback-outline={selected ? 'selected' : 'hover'}
      aria-hidden
      className={cn(
        'pointer-events-none fixed z-65 rounded-sm bg-orange-400/10 outline-2 -outline-offset-2 outline-orange-400',
        !selected && 'outline-dashed',
      )}
      style={{
        top: rect.top,
        left: rect.left,
        width: rect.width,
        height: rect.height,
      }}
    />
  );
}
