import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from 'lucide-react';
import type { CSSProperties } from 'react';
import { Toaster as Sonner, type ToasterProps } from 'sonner';

export { toast } from 'sonner';

/** Sonner's colors for each type of toast, taken from the theme. */
const typeColors = Object.fromEntries(
  [
    ['info', 'info'],
    ['success', 'success'],
    ['warning', 'warning'],
    ['error', 'destructive'],
  ].flatMap(([type, color]) => [
    [`--${type}-bg`, `var(--${color}-muted)`],
    [
      `--${type}-border`,
      `color-mix(in srgb, var(--${color}) 30%, transparent)`,
    ],
    [`--${type}-text`, `var(--${color})`],
  ]),
);

export function Toaster({ style, ...props }: ToasterProps) {
  return (
    <Sonner
      // Open dialogs turn off pointer events on the rest of the page.
      className='toaster group pointer-events-auto'
      icons={{
        success: <CircleCheckIcon className='size-4' />,
        info: <InfoIcon className='size-4' />,
        warning: <TriangleAlertIcon className='size-4' />,
        error: <OctagonXIcon className='size-4' />,
        loading: <Loader2Icon className='size-4 animate-spin' />,
      }}
      richColors
      style={
        {
          fontFamily: 'inherit',
          '--normal-bg': 'var(--popover)',
          '--normal-text': 'var(--popover-foreground)',
          '--normal-border': 'var(--border)',
          '--border-radius': 'var(--radius)',
          ...typeColors,
          ...style,
        } as CSSProperties
      }
      {...props}
    />
  );
}
