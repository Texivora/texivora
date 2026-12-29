import { Link, Outlet } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { Plus, Server, Table2 } from 'lucide-react';
import { StudioHeaderSlot } from '../../../../../../-components/shell/header-slot';
import { QueryWorkbench } from '../../../../../-components/query/workbench';
import { useBackendPart } from '../../../../../-hooks/backend-part';
import { useProjectPermission } from '../../../../../-hooks/project-access';
import { PaneEmpty, paneState } from '../../../../-layout';
import { CollectionDialog } from '../../../-components/collection-dialog';
import { CollectionMenu } from '../../../-components/collection-menu';
import { DataEnvironmentMenu } from '../../../-components/development-data';
import { DataLayout } from '../../../-components/layout';
import { LiveEditDialog } from '../../../-components/live-edit-dialog';
import { useShownCollection } from '../../../-hooks/shown-collection';

/** The Backend's collections beside the chosen one. */
function Collections() {
  const canEditData = useProjectPermission('editor.editData');
  const { collections, shown, named } = useShownCollection();

  return (
    <>
      {/* In the project bar: which data the screen shows. */}
      <StudioHeaderSlot name='heading'>
        <DataEnvironmentMenu />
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

/** The collections of the project's Backend, or how to get one. */
export const defaultState = paneState.createRenderState({
  state: 'default',
  render: function DataPage(props, { composables }) {
    const backend = useBackendPart();
    const canManage = useProjectPermission('workspace.manageProject');

    return (
      <composables.Ref {...props}>
        {backend ? (
          <Collections />
        ) : (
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
        )}
      </composables.Ref>
    );
  },
});
