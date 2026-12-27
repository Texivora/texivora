import { useQuery } from '@tanstack/react-query';
import { useNavigate, useParams } from '@tanstack/react-router';
import { pageRole, pageRoleOf, rolePages } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@texivora/ui/components/select';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { pagesQueryOptions } from '../../-utils/pages';
import {
  ExplorerGroup,
  ExplorerGroupContent,
  ExplorerGroupHeading,
  ExplorerGroupTrigger,
  useExplorerSearch,
} from '../explorer';
import { PageDeletion } from './page-deletion';
import { PageRow } from './page-row';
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
  const navigate = useNavigate();
  const [deleting, setDeleting] = useState<DeletingPage>();
  const ordinary = pages.data?.filter((page) => !pageRoleOf(page.slug)) ?? [];
  const systemPages =
    pages.data?.filter((page) => pageRoleOf(page.slug) && matches(page)) ?? [];
  // Not found and Error pages nobody has opened yet, found by search too.
  const unmade =
    site && !preview && pages.data
      ? pageRole.options.filter(
          (role) =>
            rolePages[role].name.toLocaleLowerCase().includes(query) &&
            !pages.data.some((page) => pageRoleOf(page.slug) === role),
        )
      : [];

  function matches(page: { name: string }) {
    return page.name.toLocaleLowerCase().includes(query);
  }

  /**
   * Deletes a page, unless it is the last one: a project keeps at least one.
   * The rail preview closes too readily to hold a confirmation.
   */
  function deletion(page: DeletingPage) {
    if (preview || (ordinary.length === 1 && !pageRoleOf(page.slug))) {
      return undefined;
    }

    return () => setDeleting(page);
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
                {pages.data?.filter(matches).map((page) => (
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
              ordinary
                .filter(matches)
                .map((page) => (
                  <PageRow
                    key={page.id}
                    projectId={projectId}
                    partId={partId}
                    page={page}
                    preview={preview}
                    onDelete={deletion(page)}
                  />
                ))
            )}
          </div>
        </ExplorerGroupContent>
      </ExplorerGroup>
      {(systemPages.length > 0 || unmade.length > 0) && (
        <ExplorerGroup
          groupId={`${partId}:system-pages`}
          defaultOpen={systemPages.some((page) => page.id === pageId)}
        >
          <ExplorerGroupHeading>
            <ExplorerGroupTrigger>System pages</ExplorerGroupTrigger>
          </ExplorerGroupHeading>
          <ExplorerGroupContent>
            {systemPages.map((page) => (
              <PageRow
                key={page.id}
                projectId={projectId}
                partId={partId}
                page={page}
                preview={preview}
                onDelete={deletion(page)}
              />
            ))}
            {unmade.map((role) => (
              <RolePageButton
                key={role}
                projectId={projectId}
                partId={partId}
                role={role}
              />
            ))}
          </ExplorerGroupContent>
        </ExplorerGroup>
      )}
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
