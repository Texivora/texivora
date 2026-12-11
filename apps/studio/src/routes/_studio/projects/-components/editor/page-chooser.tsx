import { useQueries } from '@tanstack/react-query';
import { Button } from '@texivora/ui/components/button';
import { pageQueryOptions } from '../../-utils/pages';
import { PageCanvas } from './canvas/surface';

export function PageChooser({
  projectId,
  partId,
  pages,
  onChoose,
}: {
  projectId: string;
  partId: string;
  pages: { id: string; name: string }[];
  onChoose: (id: string) => void;
}) {
  const queries = useQueries({
    queries: pages.map((page) => pageQueryOptions(projectId, partId, page.id)),
  });

  return (
    <section
      aria-label='Choose a split page'
      className='min-h-0 flex-1 overflow-auto bg-muted/20 p-4'
    >
      <h2 className='mb-1 text-sm font-semibold'>Open beside this page</h2>
      <p className='mb-4 text-xs text-muted-foreground'>
        Choose a page for the second pane.
      </p>
      <div className='grid grid-cols-[repeat(auto-fit,minmax(10rem,1fr))] gap-3'>
        {pages.map((page, index) => (
          <Button
            type='button'
            key={page.id}
            variant='outline'
            aria-label={`Open ${page.name} in split view`}
            className='h-auto min-w-0 cursor-pointer flex-col items-stretch gap-2 overflow-hidden p-3'
            onClick={() => onChoose(page.id)}
          >
            <div
              aria-hidden
              className='pointer-events-none flex h-28 w-full items-start justify-center overflow-hidden rounded bg-muted'
            >
              {queries[index]?.data ? (
                <div style={{ zoom: 0.12 }}>
                  <PageCanvas
                    document={queries[index]!.data!.document}
                    selectedId=''
                    preview
                    interactive={false}
                    onSelect={() => undefined}
                    scope={page.id}
                    label={`Thumbnail ${page.name}`}
                  />
                </div>
              ) : (
                <span className='p-4 text-xs text-muted-foreground'>
                  {queries[index]?.isError
                    ? 'Preview unavailable'
                    : 'Loading preview…'}
                </span>
              )}
            </div>
            <span className='truncate text-left text-xs'>{page.name}</span>
          </Button>
        ))}
      </div>
    </section>
  );
}
