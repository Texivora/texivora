import { getRouteApi, Link } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { useCatalogView } from '../-hooks/catalog-view';
import { categories } from './categories';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

export function CatalogHeading() {
  const { projectId } = projectRoute.useParams();
  const { category, search, isListing } = useCatalogView();
  const title = search.q
    ? 'Search results'
    : category
      ? categories[category].name
      : 'All plugins';

  return (
    <div className='flex flex-wrap items-center gap-2'>
      {isListing && (
        <Link
          to='/projects/$projectId/plugins'
          params={{ projectId }}
          search={{}}
          aria-label='Back to plugin categories'
          className='rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-accent-foreground focus-visible:outline-2 focus-visible:outline-ring'
        >
          <ArrowLeft aria-hidden='true' className='size-4' />
        </Link>
      )}
      <h2 className='text-lg font-semibold'>
        {isListing ? title : 'Browse plugins'}
      </h2>
    </div>
  );
}
