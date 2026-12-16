import { getRouteApi, useNavigate } from '@tanstack/react-router';
import type { listProjects } from '../../../../../server/functions';
import { openParts, selectedApp } from '../../-utils/parts';
import { ArchivePart } from './archive-part';
import { RenamePart } from './rename-part';

const projectRoute = getRouteApi('/_studio/projects/$projectId');

type Project = Awaited<ReturnType<typeof listProjects>>[number];

/**
 * Renames or archives the open part named by the URL, so the dialog survives
 * reloads and Back closes it.
 */
export function PartDialogs({
  project,
  selectedId,
}: {
  project: Project;
  selectedId: string | undefined;
}) {
  const { panel, part: partId } = projectRoute.useSearch();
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
