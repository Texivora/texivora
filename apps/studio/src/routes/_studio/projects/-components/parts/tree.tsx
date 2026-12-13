import { Link } from '@tanstack/react-router';
import { isAppPart } from '@texivora/kernel';
import { DropdownMenuItem } from '@texivora/ui/components/dropdown-menu';
import { Archive, Pencil } from 'lucide-react';
import type { ReactNode } from 'react';
import type { listProjects } from '../../../../../server/functions';
import { openParts, partDetails, sortParts } from '../../-utils/parts';
import { PartIcon } from './part-icon';
import {
  PartRow,
  PartRowActions,
  PartRowBadge,
  PartRowButton,
  PartRowContent,
  PartRowHeader,
  PartRowLabel,
  PartRowName,
  PartRowText,
} from './part-row';

type Project = Awaited<ReturnType<typeof listProjects>>[number];

/**
 * The project's open parts, shown once it has more than one. The selected
 * app's pages and tools sit beneath it.
 */
export function PartTree({
  project,
  selectedId,
  open,
  manage,
  children,
}: {
  project: Project;
  selectedId: string | undefined;
  /** Whether apps can be opened; only owners edit pages. */
  open: boolean;
  /** Whether parts can be renamed and archived from here. */
  manage: boolean;
  children?: ReactNode;
}) {
  const parts = sortParts(openParts(project.parts));

  return (
    <nav aria-label='Parts' className='mb-5'>
      <ul>
        {parts.map((part) => {
          const Icon = partDetails[part.kind].icon;

          return (
            <PartRow key={part.id}>
              <PartRowHeader>
                {open && isAppPart(part.kind) ? (
                  <PartRowButton active={part.id === selectedId}>
                    <Link
                      to='/projects/$projectId/apps/$partId'
                      params={{ projectId: project.id, partId: part.id }}
                      search={{}}
                    >
                      <PartIcon>
                        <Icon />
                      </PartIcon>
                      <PartRowName>{part.name}</PartRowName>
                    </Link>
                  </PartRowButton>
                ) : (
                  <PartRowLabel>
                    <PartIcon>
                      <Icon />
                    </PartIcon>
                    <PartRowText>
                      <PartRowName>{part.name}</PartRowName>
                      {!isAppPart(part.kind) && (
                        <PartRowBadge>Coming soon</PartRowBadge>
                      )}
                    </PartRowText>
                  </PartRowLabel>
                )}
                {manage && (
                  <PartRowActions aria-label={`${part.name} actions`}>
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
                    {/* A project keeps at least one open part. */}
                    {parts.length > 1 && (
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
              {part.id === selectedId && children && (
                <PartRowContent>{children}</PartRowContent>
              )}
            </PartRow>
          );
        })}
      </ul>
    </nav>
  );
}
