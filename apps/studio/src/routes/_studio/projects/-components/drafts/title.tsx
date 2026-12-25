import { useQuery } from '@tanstack/react-query';
import { getRouteApi } from '@tanstack/react-router';
import { appDraftQueryOptions } from '../../-utils/app-drafts';

const draftRoute = getRouteApi('/_studio/projects/$projectId/drafts/$draftId');

/**
 * What the app is called, which agent built it, and what it comes with that its
 * pages might not show.
 */
export function DraftTitle() {
  const { projectId, draftId } = draftRoute.useParams();
  const { data } = useQuery(appDraftQueryOptions(projectId, draftId));

  return data ? (
    <>
      {data.name}{' '}
      <span className='font-normal text-muted-foreground'>
        Draft by {data.agent}
        {data.collections.length > 0 &&
          `, with new collections: ${data.collections.join(', ')}`}
        {data.redirects > 0 &&
          `, sends ${data.redirects} old ${data.redirects === 1 ? 'address' : 'addresses'} to new ones`}
      </span>
    </>
  ) : (
    'Draft'
  );
}
