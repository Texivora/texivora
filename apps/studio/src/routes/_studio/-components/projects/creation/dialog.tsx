import { ClientOnly, useSearch } from '@tanstack/react-router';
import { lazy, Suspense } from 'react';

const ProjectCreation = lazy(() => import('./flow'));

export function ProjectDialog({ workspaceId }: { workspaceId: string }) {
  const { panel } = useSearch({ strict: false });

  if (panel !== 'create-project') {
    return null;
  }

  return (
    <ClientOnly>
      <Suspense fallback={null}>
        <ProjectCreation key={workspaceId} workspaceId={workspaceId} />
      </Suspense>
    </ClientOnly>
  );
}
