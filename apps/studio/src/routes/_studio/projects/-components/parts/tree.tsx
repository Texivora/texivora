import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { isAppPart, partNames } from '@texivora/kernel';
import { DropdownMenuItem } from '@texivora/ui/components/dropdown-menu';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@texivora/ui/components/tooltip';
import { Archive, Columns2, Pencil, SquareArrowOutUpRight } from 'lucide-react';
import type { ReactNode } from 'react';
import type { listProjects } from '../../../../../server/functions';
import { NewTabLink } from '../../../-components/tabs/new-tab-link';
import { pagesQueryOptions } from '../../-utils/pages';
import { openParts, partDetails, sortParts } from '../../-utils/parts';
import { appHref } from '../../-utils/project-href';
import {
  ExplorerGroup,
  ExplorerGroupContent,
  ExplorerGroupTrigger,
} from '../explorer';
import { SplitLink } from '../split/split-link';
import { BackendNavigation } from './backend-navigation';
import {
  PartRow,
  PartRowActions,
  PartRowHeader,
  PartRowName,
} from './part-row';

type Project = Awaited<ReturnType<typeof listProjects>>[number];

/**
 * Every open part owns an independent resource group; navigation never
 * changes another group's expansion state.
 */
export function PartTree({
  project,
  open,
  manage,
  children,
}: {
  project: Project;
  /** Whether apps can be opened; only owners edit pages. */
  open: boolean;
  /** Whether parts can be renamed and archived from here. */
  manage: boolean;
  children?: (part: Project['parts'][number]) => ReactNode;
}) {
  const parts = sortParts(openParts(project.parts));

  return (
    <nav aria-label='Parts' className='mb-5'>
      <ul>
        {parts.map((part) => {
          const Icon = partDetails[part.kind].icon;

          return (
            <PartRow key={part.id}>
              <ExplorerGroup groupId={part.id}>
                <PartRowHeader>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <ExplorerGroupTrigger>
                        <Icon className='size-4 shrink-0' />
                        <PartRowName>{part.name}</PartRowName>
                      </ExplorerGroupTrigger>
                    </TooltipTrigger>
                    <TooltipContent side='right'>
                      {partNames[part.kind]}
                    </TooltipContent>
                  </Tooltip>
                  {(manage || (open && isAppPart(part.kind))) && (
                    <PartRowActions aria-label={`${part.name} actions`}>
                      {open && isAppPart(part.kind) && (
                        <DropdownMenuItem asChild className='cursor-pointer'>
                          <NewTabLink href={appHref(project.id, part)}>
                            <SquareArrowOutUpRight className='size-4' />
                            Open in new tab
                          </NewTabLink>
                        </DropdownMenuItem>
                      )}
                      {open && isAppPart(part.kind) && (
                        <AppSplitItem projectId={project.id} partId={part.id} />
                      )}
                      {manage && (
                        <DropdownMenuItem className='cursor-pointer' asChild>
                          <Link
                            to='.'
                            search={(previous) => ({
                              ...previous,
                              panel: 'rename-part',
                              part: part.id,
                            })}
                          >
                            <Pencil className='size-4' />
                            Rename
                          </Link>
                        </DropdownMenuItem>
                      )}
                      {/* A project keeps at least one open part. */}
                      {manage && parts.length > 1 && (
                        <DropdownMenuItem className='cursor-pointer' asChild>
                          <Link
                            to='.'
                            search={(previous) => ({
                              ...previous,
                              panel: 'archive-part',
                              part: part.id,
                            })}
                          >
                            <Archive className='size-4' />
                            Archive
                          </Link>
                        </DropdownMenuItem>
                      )}
                    </PartRowActions>
                  )}
                </PartRowHeader>
                <ExplorerGroupContent>
                  {open && isAppPart(part.kind) && children?.(part)}
                  {part.kind === 'backend' && (
                    <BackendNavigation partId={part.id} canCreate={open} />
                  )}
                  {part.kind === 'content' && (
                    <p className='p-2 text-xs text-muted-foreground'>
                      Coming soon
                    </p>
                  )}
                </ExplorerGroupContent>
              </ExplorerGroup>
            </PartRow>
          );
        })}
      </ul>
    </nav>
  );
}

/** Opens an app's first page in split view. */
function AppSplitItem({
  projectId,
  partId,
}: {
  projectId: string;
  partId: string;
}) {
  // Menu items mount when the menu opens, so pages load only then.
  const pages = useQuery(pagesQueryOptions(projectId, partId));
  const first = pages.data?.[0];

  return first ? (
    <DropdownMenuItem asChild className='cursor-pointer'>
      <SplitLink
        projectId={projectId}
        pane={{ kind: 'page', part: partId, page: first.id }}
      >
        <Columns2 className='size-4' />
        Open in split view
      </SplitLink>
    </DropdownMenuItem>
  ) : (
    <DropdownMenuItem disabled>
      <Columns2 className='size-4' />
      Open in split view
    </DropdownMenuItem>
  );
}
