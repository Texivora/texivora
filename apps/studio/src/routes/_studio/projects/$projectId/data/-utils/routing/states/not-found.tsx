import { getRouteApi, Link } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { SearchX } from 'lucide-react';
import { PaneEmpty } from '../../../../-layout';
import { collectionFrame } from './frame';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

export const notFoundState = collectionFrame.createRenderState({
  state: 'NotFound',
  render: function CollectionNotFound(props, { composables }) {
    const { projectId } = projectRoute.useParams();

    return (
      <composables.Ref {...props}>
        <PaneEmpty
          icon={<SearchX />}
          title='Collection not found'
          description='It may have been deleted, or the link is wrong.'
        >
          <Button asChild size='sm' variant='outline'>
            <Link to='/projects/$projectId/data' params={{ projectId }}>
              Show all collections
            </Link>
          </Button>
        </PaneEmpty>
      </composables.Ref>
    );
  },
});
