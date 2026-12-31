import { lazy, Suspense } from 'react';
import { useWorkspace } from '../../-hooks/workspace';
import { ProjectPlugins } from '../plugins/studio-plugins';
import { useProjectPreview } from './preview';

// Part of the editor's code, which every screen would load otherwise.
const ProjectTools = lazy(() =>
  import('../../projects/-components/tools').then((module) => ({
    default: module.ProjectTools,
  })),
);

export function ProjectFlyout() {
  const preview = useProjectPreview();
  const { applications } = useWorkspace();
  const project = applications.data?.find(
    (project) => project.id === preview.projectId,
  );

  if (!project) {
    return null;
  }

  return (
    <aside
      aria-label='Project preview navigation'
      className='fixed top-10 bottom-0 left-16 z-40 w-80 overflow-y-auto border-r bg-card p-4 shadow-xl'
      onPointerEnter={preview.keep}
      onPointerLeave={preview.leave}
      onFocusCapture={preview.keep}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) {
          preview.leave();
        }
      }}
      onClick={(event) => {
        if (event.target instanceof HTMLElement && event.target.closest('a')) {
          preview.close();
        }
      }}
    >
      <Suspense fallback={null}>
        {/* What the plugins there ask is about this project. */}
        <ProjectPlugins projectId={project.id}>
          <ProjectTools project={project} preview />
        </ProjectPlugins>
      </Suspense>
    </aside>
  );
}
