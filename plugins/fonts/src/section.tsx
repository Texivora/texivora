import { Button } from '@texivora/ui/components/button';
import { Skeleton } from '@texivora/ui/components/skeleton';
import { Plus, Trash2 } from 'lucide-react';
import type { ComponentProps } from 'react';
import { FontDialog } from './font-dialog';
import type { AddedFont } from './index';
import { reasonOf, useAddedFonts, useRemoveFont } from './use-fonts';

function Row(props: ComponentProps<'li'>) {
  return (
    <li
      className='flex min-h-12 items-center gap-3 py-2 pr-2 pl-3'
      {...props}
    />
  );
}

function RemoveButton(props: ComponentProps<typeof Button>) {
  return (
    <Button
      type='button'
      variant='ghost'
      size='icon-sm'
      className='ml-auto cursor-pointer'
      {...props}
    >
      <Trash2 />
    </Button>
  );
}

function AddedFontRow({
  projectId,
  font: { id, name, family, license },
}: {
  projectId: string;
  font: AddedFont;
}) {
  const remove = useRemoveFont(projectId);

  return (
    <Row>
      <span
        className='min-w-0 truncate text-base'
        // Studio loads the fonts of the project.
        style={{ fontFamily: `"${name}", ${family.split(', ').at(-1)}` }}
      >
        {name}
      </span>
      <span className='shrink-0 text-xs text-muted-foreground'>{license}</span>
      {remove.isError && (
        <span role='alert' className='text-xs text-destructive'>
          {reasonOf(remove.error)}
        </span>
      )}
      <RemoveButton
        aria-label={`Remove ${name}`}
        title='Text that uses it keeps it'
        disabled={remove.isPending}
        onClick={() => remove.mutate(id)}
      />
    </Row>
  );
}

function AddedFonts({ projectId }: { projectId: string }) {
  const { data: added, isError, refetch } = useAddedFonts(projectId);

  if (isError) {
    return (
      <Row>
        <span role='alert'>Unable to load the project’s fonts.</span>
        <Button
          type='button'
          variant='link'
          size='sm'
          onClick={() => void refetch()}
        >
          Retry
        </Button>
      </Row>
    );
  }

  if (!added) {
    return (
      <Row aria-hidden='true'>
        <Skeleton className='h-5 w-32' />
        <Skeleton className='h-4 w-24' />
        <RemoveButton disabled />
      </Row>
    );
  }

  if (added.length === 0) {
    return (
      <Row>
        <span className='text-xs text-muted-foreground'>
          Text can use the fonts that every device has. Add others here.
        </span>
      </Row>
    );
  }

  return added.map((font) => (
    <AddedFontRow key={font.id} projectId={projectId} font={font} />
  ));
}

/** The fonts of a project, beside the tokens of its theme. */
export function FontsSection({ projectId }: { projectId: string }) {
  return (
    <section aria-labelledby='project-fonts' className='space-y-2'>
      <div className='flex items-center justify-between gap-2'>
        <h2 id='project-fonts' className='text-sm font-semibold'>
          Fonts
        </h2>
        <FontDialog projectId={projectId}>
          <Button
            type='button'
            variant='ghost'
            size='sm'
            className='cursor-pointer'
          >
            <Plus />
            Add font
          </Button>
        </FontDialog>
      </div>
      <ul className='divide-y rounded-md border'>
        <AddedFonts projectId={projectId} />
      </ul>
    </section>
  );
}
