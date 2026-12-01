import type { ComponentProps } from 'react';

import { MoreHorizontal } from 'lucide-react';

import { Button } from '@management-platform/ui/components/button';

import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent } from '@management-platform/ui/components/dropdown-menu';

export function StudioPageMenu(props: ComponentProps<typeof DropdownMenuContent>) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="More actions" className="shrink-0 rounded-lg">
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" {...props} />
    </DropdownMenu>
  );
}
