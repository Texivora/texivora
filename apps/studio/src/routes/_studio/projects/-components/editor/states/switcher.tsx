import { getRouteApi } from '@tanstack/react-router';
import {
  builtinState,
  type PageDocument,
  type PageNode,
  treeOrder,
} from '@texivora/kernel';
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
import { stateChoiceKey, stateLabels } from '../../../-utils/state-overrides';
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

/** What the chosen state of an element is called. */
function stateName(owner: PageNode, key: string) {
  if (key === 'ready') {
    return 'Ready';
  }

  const design = owner.states?.find(
    (state) => state.id === key || state.kind === key,
  );
  const automatic = builtinState.safeParse(key);

  if (design) {
    return design.name;
  }

  return automatic.success ? stateLabels[automatic.data] : undefined;
}

/**
 * Says which state the canvas shows, beside the page name: Automatic follows
 * development data, and choosing an element's state shows it and edits its
 * design, as its action bar does.
 */
export function StateSwitcher({ document }: { document: PageDocument }) {
  const navigate = pageRoute.useNavigate();
  const preview = useStatePreview();
  const owners = treeOrder(document.nodes).filter(
    (node) => (node.states?.length ?? 0) > 0 || node.id === preview?.owner,
  );

  if (owners.length === 0) {
    return null;
  }

  const owner = owners.find((node) => node.id === preview?.owner);
  const key =
    owner && preview ? stateChoiceKey(owner.states ?? [], preview.state) : '';
  const name = owner ? stateName(owner, key) : undefined;
  const label = owner && name ? `${stateOwnerName(owner)}: ${name}` : undefined;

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
          <span className='hidden max-w-40 truncate @3xl/studio-header:inline'>
            {label ?? 'Automatic'}
          </span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align='start'>
        <DropdownMenuRadioGroup
          value={label && owner ? `${owner.id}/${key}` : ''}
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
          {owners.map((node) => {
            const keys = (node.states ?? []).map((item) =>
              stateChoiceKey(node.states ?? [], item.id),
            );

            if (
              node.id === owner?.id &&
              key !== 'ready' &&
              !keys.includes(key)
            ) {
              keys.push(key);
            }

            return (
              <DropdownMenuGroup key={node.id}>
                <DropdownMenuSeparator />
                <DropdownMenuLabel>{stateOwnerName(node)}</DropdownMenuLabel>
                <DropdownMenuRadioItem value={`${node.id}/ready`}>
                  Ready
                </DropdownMenuRadioItem>
                {keys.map((item) => (
                  <DropdownMenuRadioItem
                    key={item}
                    value={`${node.id}/${item}`}
                  >
                    {stateName(node, item)}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuGroup>
            );
          })}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
