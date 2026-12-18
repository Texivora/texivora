import { useQuery } from '@tanstack/react-query';
import {
  getRouteApi,
  Link,
  useParams,
  useSearch,
} from '@tanstack/react-router';
import { appComponents } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import { Component as ComponentIcon } from 'lucide-react';
import { Fragment } from 'react';
import { StudioLayersTarget } from '../../../../-components/shell/header';
import { useComponents } from '../../../-hooks/components';
import { pagesQueryOptions } from '../../../-utils/pages';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** Saved designs can be opened without finding a copy on the canvas. */
export function ComponentNavigation({ appId }: { appId: string }) {
  const { projectId } = projectRoute.useParams();
  const { pageId } = useParams({ strict: false });
  const partId = appId;
  const search = useSearch({ strict: false });
  const { document, loaded } = useComponents();
  const pages = useQuery({
    ...pagesQueryOptions(projectId, partId ?? ''),
    enabled: !!partId,
  });
  const page = pageId ?? pages.data?.[0]?.id;
  const components = partId ? appComponents(document, partId) : [];

  return (
    <section aria-label='Components' className='mb-4'>
      <h2 className='mb-2 flex items-center gap-2 text-xs font-semibold'>
        <ComponentIcon className='size-3.5' />
        Components
      </h2>
      {components.map((component) => (
        <Fragment key={component.id}>
          <Button
            key={component.id}
            variant={search.component === component.id ? 'secondary' : 'ghost'}
            size='sm'
            className='w-full justify-start'
            asChild
            disabled={!page}
          >
            <Link
              to='/projects/$projectId/apps/$partId/pages/$pageId'
              params={{ projectId, partId: partId ?? '', pageId: page ?? '' }}
              search={{ component: component.id }}
            >
              <ComponentIcon className='size-3.5 shrink-0' />
              <span className='truncate'>{component.name}</span>
            </Link>
          </Button>
          {search.component === component.id && (
            <div className='ml-3 border-l pl-2'>
              <StudioLayersTarget />
            </div>
          )}
        </Fragment>
      ))}
      {loaded && components.length === 0 && (
        <p className='px-2 py-2 text-xs text-muted-foreground'>
          Select an element and choose Make component to start.
        </p>
      )}
    </section>
  );
}
