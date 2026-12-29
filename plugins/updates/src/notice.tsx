import { Button } from '@texivora/ui/components/button';
import {
  HoverCard,
  HoverCardContent,
  HoverCardTrigger,
} from '@texivora/ui/components/hover-card';
import { Download } from 'lucide-react';
import { UpdateAction } from './update-action';
import { useVersions } from './use-versions';

/** Release note text, with `backticks` shown as inline code. */
function NoteText({ children }: { children: string }) {
  return children.split(/(`[^`]+`)/).map((part, index) =>
    part.startsWith('`') && part.endsWith('`') && part.length > 2 ? (
      // biome-ignore lint/suspicious/noArrayIndexKey: parts of fixed text
      <code key={index} className='rounded bg-muted px-1 font-mono text-[11px]'>
        {part.slice(1, -1)}
      </code>
    ) : (
      part
    ),
  );
}

/** Clicking it updates, and hovering or focusing it shows what changed. */
export function UpdateNotice() {
  const { versions, hasUpdate } = useVersions();

  if (!versions || !hasUpdate) {
    return null;
  }

  const { notes, earlier } = versions;

  return (
    <UpdateAction>
      {(update) => (
        <HoverCard openDelay={150} closeDelay={150}>
          <HoverCardTrigger asChild>
            <Button
              variant='ghost'
              size='icon'
              aria-label={`Refresh to update ${versions.name} to version ${versions.newest}`}
              className='relative cursor-pointer rounded-xl text-primary'
              onClick={() => void update()}
            >
              <Download className='size-4' />
              <span className='absolute top-1.5 right-1.5 size-1.5 rounded-full bg-primary' />
            </Button>
          </HoverCardTrigger>
          <HoverCardContent
            side='right'
            align='end'
            aria-label={`${versions.name} update`}
            className='w-80 space-y-3'
          >
            <div className='space-y-1'>
              <p className='text-sm font-semibold'>
                {versions.name} {versions.newest} is available
              </p>
              <p className='text-xs text-muted-foreground'>
                Save your changes first, then refresh to update.
              </p>
            </div>
            {notes.length > 0 && (
              <div className='max-h-72 space-y-3 overflow-y-auto'>
                {notes.map((note) => (
                  <section key={note.version} className='space-y-1'>
                    <h3 className='text-xs font-medium text-muted-foreground'>
                      Version {note.version}
                    </h3>
                    <ul className='list-disc space-y-1 pl-4 text-xs'>
                      {note.changes.map((change) => (
                        <li key={change}>
                          <NoteText>{change}</NoteText>
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
                {earlier > 0 && (
                  <p className='text-xs text-muted-foreground'>
                    And{' '}
                    {earlier === 1
                      ? '1 earlier update'
                      : `${earlier} earlier updates`}
                    .
                  </p>
                )}
              </div>
            )}
            <Button
              size='sm'
              className='w-full cursor-pointer'
              onClick={() => void update()}
            >
              Refresh
            </Button>
          </HoverCardContent>
        </HoverCard>
      )}
    </UpdateAction>
  );
}
