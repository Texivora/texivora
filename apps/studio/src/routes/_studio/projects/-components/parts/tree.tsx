import { Link, useNavigate } from '@tanstack/react-router';
import { isAppPart } from '@texivora/kernel';
import { DropdownMenuItem } from '@texivora/ui/components/dropdown-menu';
import { Archive, Pencil } from 'lucide-react';
import type { ReactNode } from 'react';
import { useState } from 'react';
import type { listProjects } from '../../../../../server/functions';
import {
  openParts,
  partDetails,
  selectedApp,
  sortParts,
} from '../../-utils/parts';
import { ArchivePart } from './archive-part';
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
} from './part-row';
import { RenamePart } from './rename-part';

type Project = Awaited<ReturnType<typeof listProjects>>[number];
type TreePart = Project['parts'][number];

/**
 * The project's open parts, shown once it has more than one. The selected
 * app's pages and tools sit beneath it.
 */
export function PartTree({
  project,
  selectedId,
  manage,
  children,
}: {
  project: Project;
  selectedId: string | undefined;
  manage: boolean;
  children?: ReactNode;
}) {
  const navigate = useNavigate();
  const [renaming, setRenaming] = useState<TreePart>();
  const [archiving, setArchiving] = useState<TreePart>();
  const parts = sortParts(openParts(project.parts));

  return (
    <nav aria-label='Parts' className='mb-5'>
      <ul>
        {parts.map((part) => {
          const Icon = partDetails[part.kind].icon;

          return (
            <PartRow key={part.id}>
              <PartRowHeader>
                {isAppPart(part.kind) ? (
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
                    <PartRowName>{part.name}</PartRowName>
                    <PartRowBadge>Coming soon</PartRowBadge>
                  </PartRowLabel>
                )}
                {manage && (
                  <PartRowActions aria-label={`${part.name} actions`}>
                    <DropdownMenuItem
                      className='cursor-pointer'
                      onSelect={() => setRenaming(part)}
                    >
                      <Pencil className='size-4' />
                      Rename
                    </DropdownMenuItem>
                    {/* A project keeps at least one open part. */}
                    {parts.length > 1 && (
                      <DropdownMenuItem
                        className='cursor-pointer'
                        onSelect={() => setArchiving(part)}
                      >
                        <Archive className='size-4' />
                        Archive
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
      {renaming && (
        <RenamePart
          key={renaming.id}
          projectId={project.id}
          part={renaming}
          onClose={() => setRenaming(undefined)}
        />
      )}
      {archiving && (
        <ArchivePart
          key={archiving.id}
          projectId={project.id}
          part={archiving}
          onClose={() => setArchiving(undefined)}
          onArchived={() => {
            // Leaving an archived app opens the project's next app.
            const next = selectedApp(
              parts.filter((part) => part.id !== archiving.id),
            );

            if (archiving.id !== selectedId) {
              return;
            }

            if (next) {
              void navigate({
                to: '/projects/$projectId/apps/$partId',
                params: { projectId: project.id, partId: next.id },
                search: {},
              });
            } else {
              void navigate({
                to: '/projects/$projectId',
                params: { projectId: project.id },
                search: {},
              });
            }
          }}
        />
      )}
    </nav>
  );
}
