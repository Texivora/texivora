import { ClientOnly, useSearch } from '@tanstack/react-router';
import { lazy, Suspense } from 'react';

const ProjectCreation = lazy(() => import('./flow'));

export function ProjectDialog() {
  const { panel, createProject } = useSearch({ strict: false });

  if (!createProject && panel !== 'create-project') {
    return null;
  }

  return (
    <ClientOnly>
      <Suspense fallback={null}>
        <ProjectCreation />
      </Suspense>
    </ClientOnly>
  );
}
