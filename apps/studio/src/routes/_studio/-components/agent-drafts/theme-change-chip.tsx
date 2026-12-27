import type { ThemeChange } from '@texivora/theme-import/proposal';
import { ArrowRight } from 'lucide-react';

/** One change of a theme at a glance, with a color as it was and will be. */
export function ThemeChangeChip({ change }: { change: ThemeChange }) {
  return (
    <span className='inline-flex items-center gap-1 rounded-md border bg-background px-1.5 py-0.5 text-foreground'>
      {change.kind === 'colors' && (
        <>
          {change.before && (
            <>
              <Swatch color={change.before} />
              <ArrowRight className='size-3 text-muted-foreground' />
            </>
          )}
          <Swatch color={change.after} />
        </>
      )}
      {changeName(change)}
    </span>
  );
}

/** Spacing and radii share names such as “Medium”, so these say what it is. */
function changeName({ kind, name }: ThemeChange) {
  switch (kind) {
    case 'spacing':
      return `${name} spacing`;
    case 'radii':
      return `${name} radius`;
    default:
      return name;
  }
}

function Swatch({ color }: { color: { light: string; dark: string } }) {
  return (
    <span
      aria-hidden='true'
      className='inline-flex shrink-0 overflow-hidden rounded-sm border'
    >
      <span className='size-3' style={{ background: color.light }} />
      <span className='size-3' style={{ background: color.dark }} />
    </span>
  );
}
