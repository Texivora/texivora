import { cn } from '@texivora/ui/lib/utils';
import type { ComponentProps, ReactNode } from 'react';

const shapes: Record<string, ReactNode> = {
  bowl: (
    <>
      <path d='M30 45H130C130 85 108 100 80 100S30 85 30 45Z' />
      <ellipse cx='80' cy='45' rx='50' ry='9' fillOpacity='0.55' />
    </>
  ),
  vase: (
    <path d='M68 14H92C92 40 116 48 116 76C116 98 98 108 80 108S44 98 44 76C44 48 68 40 68 14Z' />
  ),
  mug: (
    <>
      <rect x='46' y='30' width='58' height='74' rx='9' />
      <path
        d='M104 46C132 44 132 88 104 86'
        fill='none'
        stroke='var(--brand)'
        strokeWidth='9'
      />
    </>
  ),
};

/** A pot in the page's colors, where a real site has a photo. */
export function Vessel({
  shape,
  className,
  ...props
}: ComponentProps<'svg'> & { shape: string }) {
  return (
    <svg
      viewBox='0 0 160 120'
      aria-hidden='true'
      className={cn('w-full bg-(--tint) fill-(--brand)', className)}
      {...props}
    >
      {shapes[shape]}
    </svg>
  );
}
