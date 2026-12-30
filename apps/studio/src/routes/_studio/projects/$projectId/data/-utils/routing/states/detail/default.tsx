import { getRouteApi, Link, notFound } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { Plus, Settings2 } from 'lucide-react';
import {
  useCanEditItems,
  useItemEnvironment,
} from '../../../../../../-hooks/item-environment';
import { useProjectPermission } from '../../../../../../-hooks/project-access';
import { DevelopmentDataMenu } from '../../../../-components/development-data';
import { ItemPanel } from '../../../../-components/item-panel';
import { ItemsTable } from '../../../../-components/items-table';
import { CollectionBody, ItemsArea } from '../../../../-components/layout';
import { useShownCollection } from '../../../../-hooks/shown-collection';
import { detailFrame } from './frame';

const collectionRoute = getRouteApi(
  '/_studio/projects/$projectId/data/$collectionId',
);

/** One collection's items in a table, each opening its form. */
export const detailState = detailFrame.createRenderState({
  state: 'Detail',
  render: function CollectionPage(props, { composables }) {
    const { shown: collection } = useShownCollection();
    const canEditData = useProjectPermission('editor.editData');
    const environment = useItemEnvironment();
    const canEdit = useCanEditItems(environment);

    // The route's loader found it, so it has been deleted since.
    if (!collection) {
      throw notFound({ routeId: collectionRoute.id });
    }

    return (
      <composables.Ref
        {...props}
        key={collection.id}
        heading={collection.name}
        address={`/${collection.slug}`}
        buttons={
          <>
            {environment === 'development' && (
              <DevelopmentDataMenu collection={collection} />
            )}
            {canEditData && (
              <Button asChild size='sm' variant='outline'>
                <Link
                  to='.'
                  search={(previous) => ({ ...previous, fields: 'edit' })}
                >
                  <Settings2 className='size-4' />
                  Fields
                </Link>
              </Button>
            )}
            {canEdit && (
              <Button asChild size='sm'>
                <Link
                  to='.'
                  search={(previous) => ({ ...previous, item: 'new' })}
                >
                  <Plus className='size-4' />
                  New item
                </Link>
              </Button>
            )}
          </>
        }
      >
        <CollectionBody>
          <ItemsArea>
            <ItemsTable collection={collection} />
          </ItemsArea>
          <ItemPanel collection={collection} />
        </CollectionBody>
      </composables.Ref>
    );
  },
});
