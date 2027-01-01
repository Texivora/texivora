import { getRouteApi, Link } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { X } from 'lucide-react';
import { useCatalogView } from '../-hooks/catalog-view';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** Goes back to all the plugins, searched and sorted as they were. */
export function PluginCloseButton() {
  const { projectId } = projectRoute.useParams();
  const { selected } = useCatalogView();
  const destination = selected
    ? {
        to: '/projects/$projectId/plugins/categories/$category' as const,
        params: { projectId, category: selected },
      }
    : { to: '/projects/$projectId/plugins' as const, params: { projectId } };

  return (
    <Button asChild size='icon-sm' variant='ghost'>
      <Link
        from='/projects/$projectId/plugins'
        {...destination}
        search={(previous) => ({
          ...previous,
          browse: undefined,
          edit: undefined,
          listing: 'all',
        })}
        aria-label='Close plugin'
      >
        <X />
      </Link>
    </Button>
  );
}
