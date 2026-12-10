import { useFormatForDisplay } from '@tanstack/react-hotkeys';
import { Kbd } from '@texivora/ui/components/kbd';
import { cn } from '@texivora/ui/lib/utils';

export function Shortcut({
  hotkey,
  className,
}: {
  hotkey: Parameters<ReturnType<typeof useFormatForDisplay>>[0];
  className?: string;
}) {
  const format = useFormatForDisplay();
  const parts = format(hotkey, { parts: true });
  const keys = Array.isArray(parts) ? parts.flat() : [parts];

  return (
    <span className={cn('ml-2 inline-flex items-center gap-1', className)}>
      {keys.map((key, index) => (
        <Kbd key={`${key}-${index}`}>{key}</Kbd>
      ))}
    </span>
  );
}
