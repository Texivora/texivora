import { useQuery } from '@tanstack/react-query';
import {
  Link,
  useNavigate,
  useParams,
  useSearch,
} from '@tanstack/react-router';
import { pageRole, pageRoleOf, rolePages } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from '@texivora/ui/components/context-menu';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import {
  Columns2,
  FileText,
  Plus,
  SquareArrowOutUpRight,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { StudioLayersTarget } from '../../../-components/shell/header';
import { NewTabLink } from '../../../-components/tabs/new-tab-link';
import { pagesQueryOptions } from '../../-utils/pages';
import {
  ExplorerGroup,
  ExplorerGroupContent,
  ExplorerGroupHeading,
  ExplorerGroupTrigger,
  useExplorerSearch,
} from '../explorer';
import { SplitLink } from '../split/split-link';
import { PageDeletion } from './page-deletion';
import { RolePageButton } from './role-page-button';

type DeletingPage = {
  id: string;
  name: string;
  revision: number;
  slug: string | null;
};

export function PageNavigation({
  projectId,
  partId,
  site,
  preview = false,
}: {
  projectId: string;
  partId: string;
  /** Whether the app publishes a site, which has Not found and Error pages. */
  site: boolean;
  preview?: boolean;
}) {
  const query = useExplorerSearch();
  const pages = useQuery(pagesQueryOptions(projectId, partId));
  const { pageId, partId: currentPartId } = useParams({ strict: false });
  const { component } = useSearch({ strict: false });
  const navigate = useNavigate();
  const [deleting, setDeleting] = useState<DeletingPage>();
  const ordinary = pages.data?.filter((page) => !pageRoleOf(page.slug)) ?? [];
  // Not found and Error pages nobody has opened yet, found by search too.
  const unmade =
    site && !preview && pages.data
      ? pageRole.options.filter(
          (role) =>
            rolePages[role].name.toLocaleLowerCase().includes(query) &&
            !pages.data.some((page) => pageRoleOf(page.slug) === role),
        )
      : [];

  /**
   * A project keeps at least one page, and the rail preview closes too
   * readily to hold a confirmation.
   */
  function deletable(page: DeletingPage) {
    return (
      !preview && (ordinary.length > 1 || pageRoleOf(page.slug) !== undefined)
    );
  }

  function setCreating() {
    if (pageId && currentPartId === partId && !preview) {
      void navigate({
        to: '.',
        search: (previous) => ({ ...previous, panel: 'new-page' }),
      });
    } else {
      // The app route opens the app's first page.
      void navigate({
        to: '/projects/$projectId/apps/$partId',
        params: { projectId, partId },
        search: { panel: 'new-page' },
      });
    }
  }

  return (
    <nav aria-label='Pages'>
      <ExplorerGroup groupId={`${partId}:pages`}>
        <ExplorerGroupHeading>
          <ExplorerGroupTrigger>Pages</ExplorerGroupTrigger>
          <Button
            variant='ghost'
            size='icon-xs'
            aria-label='Add page'
            className='cursor-pointer'
            onClick={setCreating}
          >
            <Plus />
          </Button>
        </ExplorerGroupHeading>
        <ExplorerGroupContent>
          <div className='sm:hidden'>
            <Select
              value={pageId}
              onValueChange={(id) =>
                void navigate({
                  to: '/projects/$projectId/apps/$partId/pages/$pageId',
                  params: { projectId, partId, pageId: id },
                  search: {},
                })
              }
            >
              <SelectTrigger aria-label='Select page'>
                <SelectValue placeholder='Select page' />
              </SelectTrigger>
              <SelectContent>
                {pages.data
                  ?.filter((page) =>
                    page.name.toLocaleLowerCase().includes(query),
                  )
                  .map((page) => (
                    <SelectItem key={page.id} value={page.id}>
                      {page.name}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
          <div className='hidden sm:block'>
            {pages.isError ? (
              <Button
                variant='ghost'
                size='sm'
                className='cursor-pointer'
                onClick={() => void pages.refetch()}
              >
                Retry pages
              </Button>
            ) : (
              pages.data
                ?.filter((page) =>
                  page.name.toLocaleLowerCase().includes(query),
                )
                .map((page) => (
                  <ContextMenu key={page.id}>
                    <ContextMenuTrigger asChild>
                      <div className='group/page mb-1 flex items-center gap-0.5'>
                        <Button
                          variant={page.id === pageId ? 'secondary' : 'ghost'}
                          size='sm'
                          asChild
                          className='min-w-0 flex-1 justify-start'
                        >
                          <Link
                            to='/projects/$projectId/apps/$partId/pages/$pageId'
                            params={{ projectId, partId, pageId: page.id }}
                            search={{}}
                            aria-current={
                              page.id === pageId ? 'page' : undefined
                            }
                            className='cursor-pointer'
                          >
                            <FileText className='size-3.5 shrink-0' />
                            <span className='truncate'>{page.name}</span>
                          </Link>
                        </Button>
                        {deletable(page) && (
                          <Button
                            type='button'
                            variant='ghost'
                            size='icon-xs'
                            aria-label={`Delete ${page.name}`}
                            title='Delete page'
                            className='shrink-0 cursor-pointer text-muted-foreground opacity-0 group-hover/page:opacity-100 hover:text-destructive focus-visible:opacity-100'
                            onClick={() => setDeleting(page)}
                          >
                            <Trash2 />
                          </Button>
                        )}
                      </div>
                    </ContextMenuTrigger>
                    <ContextMenuContent>
                      <ContextMenuItem className='cursor-pointer' asChild>
                        <Link
                          to='/projects/$projectId/apps/$partId/pages/$pageId'
                          params={{ projectId, partId, pageId: page.id }}
                          search={{}}
                        >
                          Edit page
                        </Link>
                      </ContextMenuItem>
                      <ContextMenuItem className='cursor-pointer' asChild>
                        <Link
                          to='/projects/$projectId/apps/$partId/pages/$pageId'
                          params={{ projectId, partId, pageId: page.id }}
                          search={{ view: 'preview' }}
                        >
                          Preview page
                        </Link>
                      </ContextMenuItem>
                      <ContextMenuItem asChild className='cursor-pointer'>
                        <NewTabLink
                          href={`/projects/${projectId}/apps/${partId}/pages/${page.id}`}
                        >
                          <SquareArrowOutUpRight />
                          Open in new tab
                        </NewTabLink>
                      </ContextMenuItem>
                      <ContextMenuItem asChild className='cursor-pointer'>
                        <SplitLink
                          projectId={projectId}
                          pane={{ kind: 'page', part: partId, page: page.id }}
                        >
                          <Columns2 />
                          Open in split view
                        </SplitLink>
                      </ContextMenuItem>
                      {deletable(page) && (
                        <ContextMenuItem
                          className='cursor-pointer text-destructive'
                          onSelect={() => setDeleting(page)}
                        >
                          <Trash2 />
                          Delete page
                        </ContextMenuItem>
                      )}
                    </ContextMenuContent>
                    {page.id === pageId && !component && !preview && (
                      <div className='ml-3 border-l pl-2'>
                        <StudioLayersTarget />
                      </div>
                    )}
                  </ContextMenu>
                ))
            )}
            {unmade.map((role) => (
              <RolePageButton
                key={role}
                projectId={projectId}
                partId={partId}
                role={role}
              />
            ))}
          </div>
        </ExplorerGroupContent>
      </ExplorerGroup>
      <PageDeletion
        projectId={projectId}
        partId={partId}
        page={deleting}
        open={deleting !== undefined}
        onOpenChange={(open) => {
          if (!open) {
            setDeleting(undefined);
          }
        }}
        onDeleted={(id, remaining) => {
          if (id === pageId) {
            void navigate({
              to: '/projects/$projectId/apps/$partId/pages/$pageId',
              params: { projectId, partId, pageId: remaining },
              search: {},
            });
          }
        }}
      />
    </nav>
  );
}
