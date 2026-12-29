import { useQuery } from '@tanstack/react-query';
import {
  getRouteApi,
  Link,
  useNavigate,
  useParams,
  useSearch,
} from '@tanstack/react-router';
import {
  appComponents,
  createPageDocument,
  freeComponentName,
} from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import { Component as ComponentIcon, Plus } from 'lucide-react';
import { Fragment } from 'react';
import { StudioLayersTarget } from '../../../../-components/shell/header';
import { useComponents, useSaveComponents } from '../../../-hooks/components';
import { useProjectPermission } from '../../../-hooks/project-access';
import { pagesQueryOptions } from '../../../-utils/pages';
import {
  ExplorerGroup,
  ExplorerGroupContent,
  ExplorerGroupHeading,
  ExplorerGroupTrigger,
  useExplorerSearch,
} from '../../explorer';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** Saved designs can be opened without finding a copy on the canvas. */
export function ComponentNavigation({ appId }: { appId: string }) {
  const { projectId } = projectRoute.useParams();
  const { pageId, partId: currentPartId } = useParams({ strict: false });
  const query = useExplorerSearch();
  const save = useSaveComponents();
  const navigate = useNavigate();
  const partId = appId;
  const search = useSearch({ strict: false });
  const { document, loaded } = useComponents();
  const canEdit = useProjectPermission('editor.editComponents');
  const pages = useQuery({
    ...pagesQueryOptions(projectId, partId ?? ''),
    enabled: !!partId,
  });
  const page =
    currentPartId === appId
      ? (pageId ?? pages.data?.[0]?.id)
      : pages.data?.[0]?.id;
  const components = appComponents(document, partId).filter((item) =>
    item.name.toLocaleLowerCase().includes(query),
  );

  if (!canEdit) {
    return null;
  }

  return (
    <section aria-label='Components'>
      <ExplorerGroup groupId={`${appId}:components`}>
        <ExplorerGroupHeading>
          <ExplorerGroupTrigger>Components</ExplorerGroupTrigger>
          <Button
            type='button'
            variant='ghost'
            size='icon-xs'
            aria-label='Add component'
            title='Add component'
            disabled={!page || !loaded || save.isPending}
            onClick={() => {
              const id = crypto.randomUUID();
              const design = createPageDocument();
              design.nodes[0]!.width = { mode: 'fixed', value: 320 };
              design.nodes[0]!.height = { mode: 'hug', min: 120 };
              void save
                .mutateAsync((latest) => ({
                  ...latest,
                  components: [
                    ...latest.components,
                    {
                      id,
                      name: freeComponentName(latest, 'Component'),
                      scope: { apps: [appId] },
                      design,
                      props: [],
                    },
                  ],
                }))
                .then(() =>
                  navigate({
                    to: '/projects/$projectId/apps/$partId/pages/$pageId',
                    params: { projectId, partId: appId, pageId: page! },
                    search: { component: id },
                  }),
                )
                .catch(() => undefined);
            }}
          >
            <Plus />
          </Button>
        </ExplorerGroupHeading>
        <ExplorerGroupContent>
          {components.map((component) => (
            <Fragment key={component.id}>
              <Button
                key={component.id}
                variant={
                  search.component === component.id ? 'secondary' : 'ghost'
                }
                size='sm'
                className='w-full justify-start'
                asChild
                disabled={!page}
              >
                <Link
                  to='/projects/$projectId/apps/$partId/pages/$pageId'
                  params={{
                    projectId,
                    partId: partId ?? '',
                    pageId: page ?? '',
                  }}
                  search={{ component: component.id }}
                >
                  <ComponentIcon className='size-3.5 shrink-0' />
                  <span className='truncate'>{component.name}</span>
                </Link>
              </Button>
              {search.component === component.id && currentPartId === appId && (
                <div className='ml-3 border-l pl-2'>
                  <StudioLayersTarget />
                </div>
              )}
            </Fragment>
          ))}
          {loaded && components.length === 0 && (
            <p className='px-2 py-2 text-xs text-muted-foreground'>
              {query
                ? 'No matching components.'
                : 'Create a component or make one from an element.'}
            </p>
          )}
        </ExplorerGroupContent>
      </ExplorerGroup>
    </section>
  );
}
