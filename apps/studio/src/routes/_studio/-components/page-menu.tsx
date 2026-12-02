import { Button } from '@texivora/ui/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from '@texivora/ui/components/dropdown-menu';
import { withRenderIf } from '@texivora/ui/lib/render-if';
import { MoreHorizontal } from 'lucide-react';
import type { ComponentProps } from 'react';

export const StudioPageMenu = withRenderIf(function StudioPageMenu(
  props: ComponentProps<typeof DropdownMenuContent>,
) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant='ghost'
          size='icon'
          aria-label='More actions'
          className='shrink-0 rounded-lg'
        >
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align='end' {...props} />
    </DropdownMenu>
  );
});
