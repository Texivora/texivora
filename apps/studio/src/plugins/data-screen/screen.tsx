import { Link, Outlet } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { Plus, Server, Table2 } from 'lucide-react';
import { StudioHeaderSlot } from '../../routes/_studio/-components/shell/header-slot';
import { ProjectPaneActions } from '../../routes/_studio/projects/-components/pane';
import { StudioScreenBoundary } from '../../routes/_studio/projects/-components/plugin-screen-boundary';
import { QueryWorkbench } from '../../routes/_studio/projects/-components/query/workbench';
import { useBackendPart } from '../../routes/_studio/projects/-hooks/backend-part';
import { useProjectPermission } from '../../routes/_studio/projects/-hooks/project-access';
import { PaneEmpty } from '../../routes/_studio/projects/$projectId/-layout';
import { CollectionDialog } from '../../routes/_studio/projects/$projectId/data/-components/collection-dialog';
import { CollectionMenu } from '../../routes/_studio/projects/$projectId/data/-components/collection-menu';
import { DataEnvironmentMenu } from '../../routes/_studio/projects/$projectId/data/-components/development-data';
import { DataLayout } from '../../routes/_studio/projects/$projectId/data/-components/layout';
import { LiveEditDialog } from '../../routes/_studio/projects/$projectId/data/-components/live-edit-dialog';
import { useShownCollection } from '../../routes/_studio/projects/$projectId/data/-hooks/shown-collection';

/** The Backend's collections beside the chosen one. */
function Collections() {
  const canEditData = useProjectPermission('editor.editData');
  const { collections, shown, named } = useShownCollection();

  return (
    <>
      {/* Which data the screen shows. */}
      <StudioHeaderSlot name='page'>
        <ProjectPaneActions>
          <DataEnvironmentMenu />
        </ProjectPaneActions>
      </StudioHeaderSlot>
      {collections.length === 0 && !named ? (
        <PaneEmpty
          icon={<Table2 />}
          title='No collections yet'
          description={
            canEditData
              ? 'A collection holds content such as blog posts, products or team members, for pages to show.'
              : 'The project’s owners and designers have not added any collections.'
          }
        >
          {canEditData && (
            <Button asChild size='sm'>
              <Link
                to='.'
                search={(previous) => ({ ...previous, fields: 'new' })}
              >
                <Plus className='size-4' />
                New collection
              </Link>
            </Button>
          )}
        </PaneEmpty>
      ) : (
        <QueryWorkbench>
          <DataLayout>
            <CollectionMenu collections={collections} shown={shown} />
            <Outlet />
          </DataLayout>
        </QueryWorkbench>
      )}
      <CollectionDialog collection={shown} />
      <LiveEditDialog />
    </>
  );
}

function NoBackend() {
  const canManage = useProjectPermission('workspace.manageProject');

  return (
    <PaneEmpty
      icon={<Server />}
      title='No Backend'
      description='Collections live in a Backend, which every app of the project shares.'
    >
      {canManage && (
        <Button asChild size='sm'>
          <Link
            to='.'
            search={(previous) => ({ ...previous, panel: 'add-part' })}
          >
            <Plus className='size-4' />
            Add a Backend
          </Link>
        </Button>
      )}
    </PaneEmpty>
  );
}

/** The collections of the project's Backend, or how to get one. */
export default function DataScreen() {
  return (
    <StudioScreenBoundary subject='collections'>
      {useBackendPart() ? <Collections /> : <NoBackend />}
    </StudioScreenBoundary>
  );
}
