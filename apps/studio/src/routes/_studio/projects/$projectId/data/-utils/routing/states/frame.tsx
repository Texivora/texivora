import { reactNode } from '@jfdevelops/react-layout-adapter-zod';
import { z } from 'zod';
import {
  CollectionActions,
  CollectionAddress,
  CollectionHeader,
  CollectionTitle,
  CollectionView,
} from '../../../../../-components/collection-frame';
import { createRenderState } from '../../../../../-components/pane-layout';

/** One collection's header and content; each state fills only the content. */
export const collectionFrame = createRenderState({
  state: 'Frame',
  composables: (create) => ({
    Detail: create({
      name: ({ capitalize, resource }) => `${capitalize(resource)}Detail`,
      wrapWith: CollectionView,
    }),
    DetailHeader: create({
      name: ({ capitalize, resource }) => `${capitalize(resource)}DetailHeader`,
      wrapWith: CollectionHeader,
    }),
    DetailTitle: create({
      name: ({ capitalize, resource }) => `${capitalize(resource)}DetailTitle`,
      wrapWith: CollectionTitle,
    }),
    DetailAddress: create({
      name: ({ capitalize, resource }) =>
        `${capitalize(resource)}DetailAddress`,
      wrapWith: CollectionAddress,
    }),
    DetailActions: create({
      name: ({ capitalize, resource }) =>
        `${capitalize(resource)}DetailActions`,
      wrapWith: CollectionActions,
    }),
  }),
  props: {
    custom: {
      heading: z.string().optional(),
      address: z.string().optional(),
      buttons: reactNode().optional(),
    },
  },
  render: function CollectionFrame(
    { children, heading, address, buttons },
    { composables },
  ) {
    return (
      <composables.Detail aria-label={heading ?? 'Collection'}>
        {heading && (
          <composables.DetailHeader>
            <composables.DetailTitle>{heading}</composables.DetailTitle>
            <composables.DetailAddress>{address}</composables.DetailAddress>
            <composables.DetailActions>{buttons}</composables.DetailActions>
          </composables.DetailHeader>
        )}
        {children}
      </composables.Detail>
    );
  },
});
