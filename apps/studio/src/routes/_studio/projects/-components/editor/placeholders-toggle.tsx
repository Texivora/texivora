import { getRouteApi } from '@tanstack/react-router';
import { Button } from '@texivora/ui/components/button';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@texivora/ui/components/tooltip';
import { Braces } from 'lucide-react';

const pageRoute = getRouteApi(
  '/_studio/projects/$projectId/apps/$partId/pages/$pageId',
);

/**
 * The Placeholders view: linked elements show their own values instead of
 * their data, to design them without it.
 */
export function PlaceholdersToggle() {
  const { placeholders } = pageRoute.useSearch();
  const navigate = pageRoute.useNavigate();
  const on = placeholders === true;

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type='button'
          variant='ghost'
          size='icon'
          aria-label='Placeholders'
          aria-pressed={on}
          className='size-7 cursor-pointer text-muted-foreground aria-pressed:bg-muted aria-pressed:text-foreground'
          onClick={() =>
            void navigate({
              to: '.',
              search: (previous) => ({
                ...previous,
                placeholders: on ? undefined : true,
              }),
              replace: true,
            })
          }
        >
          <Braces className='size-3.5' />
        </Button>
      </TooltipTrigger>
      <TooltipContent>
        {on ? 'Show data' : 'Show placeholders instead of data'}
      </TooltipContent>
    </Tooltip>
  );
}
