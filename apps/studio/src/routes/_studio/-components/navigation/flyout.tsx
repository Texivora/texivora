import { useWorkspace } from '../../-hooks/workspace';
import { ProjectTools } from '../../projects/-components/tools';
import { useProjectPreview } from './preview';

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
      <ProjectTools project={project} preview />
    </aside>
  );
}
