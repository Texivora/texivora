import { getRouteApi } from '@tanstack/react-router';
import { type PageDocument, type PageNode, treeOrder } from '@texivora/kernel';
import { Button } from '@texivora/ui/components/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@texivora/ui/components/dropdown-menu';
import { Layers2 } from 'lucide-react';
import { useStatePreview } from './preview';

const pageRoute = getRouteApi(
  '/_studio/projects/$projectId/apps/$partId/pages/$pageId',
);

/** How Studio names an element that has states. */
export function stateOwnerName(node: PageNode) {
  if (node.name) {
    return node.name;
  }

  return node.parentId === null ? 'Page' : `${node.type} element`;
}

/**
 * Chooses which state the canvas shows: Automatic follows development data,
 * and choosing an element's state shows it and edits its design.
 */
export function StateSwitcher({ document }: { document: PageDocument }) {
  const navigate = pageRoute.useNavigate();
  const preview = useStatePreview();
  const owners = treeOrder(document.nodes).filter(
    (node) => (node.states?.length ?? 0) > 0,
  );

  if (owners.length === 0) {
    return null;
  }

  const owner = owners.find((node) => node.id === preview?.owner);
  const chosen = owner?.states?.find((item) => item.id === preview?.state);
  const label = preview?.state === 'ready' && owner ? 'Ready' : chosen?.name;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type='button'
          variant={label ? 'secondary' : 'ghost'}
          size='sm'
          aria-label='Element state'
          className='ml-1 shrink-0'
        >
          <Layers2 />
          <span className='max-w-32 truncate'>{label ?? 'Automatic'}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align='start'>
        <DropdownMenuRadioGroup
          value={label && preview ? `${preview.owner}/${preview.state}` : ''}
          onValueChange={(value) => {
            const [stateOwner, state] = value.split('/');

            void navigate({
              to: '.',
              resetScroll: false,
              search: (previous) => ({
                ...previous,
                stateOwner: value ? stateOwner : undefined,
                state: value ? state : undefined,
              }),
            });
          }}
        >
          <DropdownMenuRadioItem value=''>Automatic</DropdownMenuRadioItem>
          {owners.map((node) => (
            <DropdownMenuGroup key={node.id}>
              <DropdownMenuSeparator />
              <DropdownMenuLabel>{stateOwnerName(node)}</DropdownMenuLabel>
              <DropdownMenuRadioItem value={`${node.id}/ready`}>
                Ready
              </DropdownMenuRadioItem>
              {node.states?.map((item) => (
                <DropdownMenuRadioItem
                  key={item.id}
                  value={`${node.id}/${item.id}`}
                >
                  {item.name}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuGroup>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
