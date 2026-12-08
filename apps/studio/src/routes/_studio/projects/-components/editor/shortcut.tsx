import { useFormatForDisplay } from '@tanstack/react-hotkeys';
import { Kbd } from '@texivora/ui/components/kbd';

export function Shortcut({
  hotkey,
}: {
  hotkey: Parameters<ReturnType<typeof useFormatForDisplay>>[0];
}) {
  const format = useFormatForDisplay();
  const parts = format(hotkey, { parts: true });
  const keys = Array.isArray(parts) ? parts.flat() : [parts];

  return (
    <span className='ml-2 inline-flex items-center gap-1'>
      {keys.map((key, index) => (
        <Kbd key={`${key}-${index}`}>{key}</Kbd>
      ))}
    </span>
  );
}
