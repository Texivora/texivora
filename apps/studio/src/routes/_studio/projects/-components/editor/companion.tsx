import { useQuery } from '@tanstack/react-query';
import { Button } from '@texivora/ui/components/button';
import { useStudioTabs } from '../../../-components/tabs/state';
import { pageQueryOptions } from '../../-utils/pages';
import { PageCanvas } from './canvas/surface';

export function CompanionBoard({
  projectId,
  pageId,
  name,
  onFocus,
  showTitle = true,
}: {
  projectId: string;
  pageId: string;
  name: string;
  showTitle?: boolean;
  onFocus: (node?: string) => void;
}) {
  const query = useQuery(pageQueryOptions(projectId, pageId));
  const tabs = useStudioTabs();
  const draft = tabs.getDraft(`${projectId}/${pageId}`);

  return (
    <section aria-label={`Page board ${name}`} className='w-max'>
      {showTitle && (
        <Button
          type='button'
          variant='link'
          size='sm'
          className='mb-2 cursor-pointer px-0'
          onClick={() => onFocus()}
        >
          Edit {name}
        </Button>
      )}
      {query.data ? (
        <div
          onDoubleClick={(event) =>
            onFocus(
              event.target instanceof HTMLElement
                ? event.target.closest<HTMLElement>('[data-element-id]')
                    ?.dataset.elementId
                : undefined,
            )
          }
        >
          <PageCanvas
            document={draft?.values.document ?? query.data.document}
            selectedId=''
            preview
            onSelect={() => undefined}
            label={`Preview ${name}`}
            scope={pageId}
          />
        </div>
      ) : query.isError ? (
        <div className='p-6 text-sm'>
          Page unavailable.{' '}
          <Button
            type='button'
            variant='link'
            className='cursor-pointer'
            onClick={() => void query.refetch()}
          >
            Retry
          </Button>
        </div>
      ) : (
        <p role='status' className='p-6 text-sm'>
          Loading page…
        </p>
      )}
    </section>
  );
}
