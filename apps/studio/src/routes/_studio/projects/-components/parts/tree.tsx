import { useNavigate } from '@tanstack/react-router';
import type { ReactNode } from 'react';
import { useState } from 'react';
import type { listProjects } from '../../../../../server/functions';
import { openParts, selectedApp, sortParts } from '../../-utils/parts';
import { ArchivePart } from './archive-part';
import { PartRow } from './part-row';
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
        {parts.map((part) => (
          <PartRow
            key={part.id}
            projectId={project.id}
            part={part}
            selected={part.id === selectedId}
            // A project keeps at least one open part.
            actions={{ rename: manage, archive: manage && parts.length > 1 }}
            onRename={() => setRenaming(part)}
            onArchive={() => setArchiving(part)}
          >
            {children}
          </PartRow>
        ))}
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
