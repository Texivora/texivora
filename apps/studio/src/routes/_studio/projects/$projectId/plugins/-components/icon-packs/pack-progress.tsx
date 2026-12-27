import { Progress } from '@texivora/ui/components/progress';

/** How far work on a pack is, which stops when Studio is closed. */
export function PackProgress({
  label,
  percent,
}: {
  label: string;
  /** Unknown until the first part is done. */
  percent: number | null;
}) {
  return (
    <div className='space-y-1.5' role='status'>
      <Progress value={percent} aria-label={label} />
      <p className='text-xs text-muted-foreground tabular-nums'>
        {label}
        {percent === null ? '…' : ` · ${percent}%`}. Keep Studio open until it
        is done.
      </p>
    </div>
  );
}
