import { useMutation } from '@tanstack/react-query';
import { Button } from '@texivora/ui/components/button';
import { ArchiveRestore } from 'lucide-react';
import type { listProjects } from '../../../../../server/functions';
import { restorePartMutationOptions } from '../../-utils/part-mutations';
import { partDetails, sortParts } from '../../-utils/parts';
import { PartIcon } from './part-icon';

type Project = Awaited<ReturnType<typeof listProjects>>[number];

/** The project's archived parts, each with a way back. */
export function ArchivedParts({ project }: { project: Project }) {
  const mutation = useMutation(restorePartMutationOptions());
  const archived = sortParts(project.parts.filter((part) => part.archived));

  if (archived.length === 0) {
    return null;
  }

  return (
    <section aria-label='Archived parts' className='space-y-2'>
      <h3 className='text-xs font-semibold text-muted-foreground'>Archived</h3>
      {archived.map((part) => {
        const Icon = partDetails[part.kind].icon;

        return (
          <div key={part.id} className='flex items-center gap-2 text-sm'>
            <PartIcon className='text-muted-foreground'>
              <Icon />
            </PartIcon>
            <span className='min-w-0 flex-1 truncate'>{part.name}</span>
            <Button
              type='button'
              variant='outline'
              size='xs'
              disabled={mutation.isPending}
              className='cursor-pointer'
              onClick={() =>
                mutation.mutate({
                  data: {
                    projectId: project.id,
                    partId: part.id,
                    expectedRevision: part.revision,
                  },
                })
              }
            >
              <ArchiveRestore />
              Restore {part.name}
            </Button>
          </div>
        );
      })}
      {mutation.isError && (
        <p role='alert' className='text-xs text-destructive'>
          {mutation.error instanceof Error
            ? mutation.error.message
            : 'Unable to restore this part.'}
        </p>
      )}
    </section>
  );
}
