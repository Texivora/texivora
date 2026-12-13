import { useNavigate } from '@tanstack/react-router';
import type { listProjects } from '../../../../../server/functions';
import { openParts, selectedApp } from '../../-utils/parts';
import { ArchivePart } from './archive-part';
import { RenamePart } from './rename-part';

type Project = Awaited<ReturnType<typeof listProjects>>[number];

/**
 * Renames or archives the open part named by the URL, so the dialog survives
 * reloads and Back closes it.
 */
export function PartDialogs({
  project,
  panel,
  partId,
  selectedId,
}: {
  project: Project;
  panel: string | undefined;
  partId: string | undefined;
  selectedId: string | undefined;
}) {
  const navigate = useNavigate();
  const parts = openParts(project.parts);
  const part = parts.find((item) => item.id === partId);

  function close() {
    void navigate({
      to: '.',
      resetScroll: false,
      search: (previous) => ({
        ...previous,
        panel: undefined,
        part: undefined,
      }),
    });
  }

  if (!part) {
    return null;
  }

  if (panel === 'rename-part') {
    return (
      <RenamePart
        key={part.id}
        projectId={project.id}
        part={part}
        onClose={close}
      />
    );
  }

  // A project keeps at least one open part.
  if (panel !== 'archive-part' || parts.length < 2) {
    return null;
  }

  return (
    <ArchivePart
      key={part.id}
      projectId={project.id}
      part={part}
      onClose={close}
      onArchived={() => {
        if (part.id !== selectedId) {
          close();

          return;
        }

        // Leaving an archived app opens the project's next app.
        const next = selectedApp(parts.filter((item) => item.id !== part.id));

        void navigate(
          next
            ? {
                to: '/projects/$projectId/apps/$partId',
                params: { projectId: project.id, partId: next.id },
                search: {},
              }
            : {
                to: '/projects/$projectId',
                params: { projectId: project.id },
                search: {},
              },
        );
      }}
    />
  );
}
