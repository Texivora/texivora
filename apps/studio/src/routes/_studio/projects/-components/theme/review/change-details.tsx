import type { ThemeChange } from '@texivora/theme-import/proposal';
import { ArrowRight } from 'lucide-react';
import { colorSchemes } from '../editor';

/** What each field of a token is called, in the order they are listed. */
const fieldNames = {
  light: 'Light',
  dark: 'Dark',
  value: 'Size',
  fontFamily: 'Font',
  fontSize: 'Size',
  fontWeight: 'Weight',
  lineHeight: 'Line height',
  letterSpacing: 'Letter spacing',
};
const pixels = new Set(['value', 'fontSize', 'letterSpacing']);

type FieldChange = {
  field: string;
  /** Undefined when the token is new. */
  before: string | undefined;
  after: string;
};

function written(field: string, value: unknown) {
  return pixels.has(field) ? `${value}px` : String(value);
}

function changedFields(
  change: ThemeChange,
  replaced: ThemeChange['before'],
): FieldChange[] {
  if (change.kind === 'colorScheme') {
    return [
      {
        field: 'Shown',
        before:
          typeof replaced === 'string' ? colorSchemes[replaced] : undefined,
        after: colorSchemes[change.after],
      },
    ];
  }

  const before: Record<string, unknown> | undefined = change.before;
  const after: Record<string, unknown> = change.after;
  const current: Record<string, unknown> | undefined =
    typeof replaced === 'object' ? replaced : undefined;

  return Object.entries(fieldNames)
    .filter(([field]) => field in after && before?.[field] !== after[field])
    .map(([field, name]) => ({
      field: name,
      before: current && written(field, current[field]),
      after: written(field, after[field]),
    }));
}

/** Each field that a change sets, as it is and as it would be. */
export function ThemeChangeDetails({
  change,
  replaced,
}: {
  change: ThemeChange;
  /** What it replaces, which can be an unsaved edit. */
  replaced: ThemeChange['before'];
}) {
  const color = change.kind === 'colors';

  return (
    <dl className='grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1 text-xs'>
      {changedFields(change, replaced).map(({ field, before, after }) => (
        <div key={field} className='col-span-2 grid grid-cols-subgrid'>
          <dt className='text-muted-foreground'>{field}</dt>
          <dd className='flex min-w-0 flex-wrap items-center gap-1.5'>
            {before !== undefined && (
              <>
                <del className='inline-flex items-center gap-1.5 text-muted-foreground'>
                  {color && <Swatch color={before} />}
                  {before}
                </del>
                <ArrowRight
                  aria-hidden
                  className='size-3 shrink-0 text-muted-foreground'
                />
              </>
            )}
            <ins className='inline-flex items-center gap-1.5 font-medium no-underline'>
              {color && <Swatch color={after} />}
              {after}
            </ins>
          </dd>
        </div>
      ))}
    </dl>
  );
}

function Swatch({ color }: { color: string }) {
  return (
    <span
      aria-hidden
      className='size-4 shrink-0 rounded border'
      style={{ background: color }}
    />
  );
}
