import { getRouteApi, Link } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import { X } from 'lucide-react';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

/** Goes back to all the plugins, searched and sorted as they were. */
export function PluginCloseButton() {
  const { projectId } = projectRoute.useParams();

  return (
    <Button asChild size='icon-sm' variant='ghost'>
      <Link
        from='/projects/$projectId/plugins'
        to='/projects/$projectId/plugins'
        params={{ projectId }}
        search={(previous) => previous}
        aria-label='Close plugin'
      >
        <X />
      </Link>
    </Button>
  );
}
