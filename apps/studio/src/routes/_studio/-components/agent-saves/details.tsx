import { Badge } from '@texivora/ui/components/badge';
import type { SavedNotification } from '../../-utils/notifications';

/** How many names are shown before the rest are only counted. */
const shownNames = 6;

/** What an agent saved by itself, and how it says it was asked. */
export function SavedDetails({ save }: { save: SavedNotification }) {
  const { names, count } = save.parts;
  const shown = names.slice(0, shownNames);

  return (
    <>
      {shown.length > 0 && (
        <ul aria-label='Saved' className='flex flex-wrap gap-1.5'>
          {shown.map((name, index) => (
            // Two of them can have the same name.
            <li key={`${index}/${name}`} className='max-w-full'>
              <Badge variant='success' className='max-w-full'>
                <span className='truncate'>{name}</span>
              </Badge>
            </li>
          ))}
          {count > shown.length && (
            <li className='py-0.5 text-muted-foreground'>
              and {count - shown.length} more
            </li>
          )}
        </ul>
      )}
      {save.requested && (
        <p className='break-words text-muted-foreground'>
          {save.agent} says you asked: “{save.requested}”
        </p>
      )}
    </>
  );
}
