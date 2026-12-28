import { useQuery } from '@tanstack/react-query';
import { Link, useMatch, useParams } from '@tanstack/react-router';
import { isAppPart, partNames } from '@texivora/kernel';
import { DropdownMenuItem } from '@texivora/ui/components/dropdown-menu';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@texivora/ui/components/tooltip';
import { Archive, Columns2, Pencil, SquareArrowOutUpRight } from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import type { listProjects } from '../../../../../server/functions';
import { NewTabLink } from '../../../-components/tabs/new-tab-link';
import { updateProjectSession } from '../../../-utils/studio-session';
import { pagesQueryOptions } from '../../-utils/pages';
import {
  backendPart,
  openParts,
  partDetails,
  sortParts,
} from '../../-utils/parts';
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
 * The part that someone works in is expanded, and the others are not. Opening
 * or closing one by hand holds until they go to another part.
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
  const current = useCurrentPart(project.id, parts);
  useForgetToggles(project.id, parts, current?.id);

  return (
    <nav aria-label='Parts' className='mb-5'>
      <ul>
        {parts.map((part) => {
          const Icon = partDetails[part.kind].icon;

          return (
            <PartRow key={part.id}>
              <ExplorerGroup
                groupId={part.id}
                defaultOpen={part.id === current?.id}
              >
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

/**
 * The part whose page or data is open. Screens of the whole project, such as
 * Theme, keep the last one, or else the first.
 */
function useCurrentPart(projectId: string, parts: Project['parts']) {
  const { partId } = useParams({ strict: false });
  const data = useMatch({
    from: '/_studio/projects/$projectId/data',
    shouldThrow: false,
  });
  const openId =
    data?.params.projectId === projectId ? backendPart(parts)?.id : partId;
  const open = parts.find((part) => part.id === openId);
  const [last, setLast] = useState(open);

  if (open && open.id !== last?.id) {
    setLast(open);
  }

  return open ?? parts.find((part) => part.id === last?.id) ?? parts[0];
}

/** Forgets which parts were opened or closed once another part is current. */
function useForgetToggles(
  projectId: string,
  parts: Project['parts'],
  currentId: string | undefined,
) {
  const previous = useRef({ projectId, currentId });

  useEffect(() => {
    const { current: before } = previous;
    previous.current = { projectId, currentId };

    if (before.projectId !== projectId || before.currentId === currentId) {
      return;
    }

    const partIds = new Set<string>(parts.map(({ id }) => id));

    updateProjectSession(projectId, (session) => ({
      ...session,
      explorer: Object.fromEntries(
        Object.entries(session.explorer ?? {}).filter(
          ([groupId]) => !partIds.has(groupId),
        ),
      ),
    }));
  }, [projectId, parts, currentId]);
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
