import type { listProjects } from '../../../../../server/functions';
import { ComponentNavigation } from '../editor/components/navigation';
import { PageNavigation } from '../editor/navigation';

type Project = Awaited<ReturnType<typeof listProjects>>[number];

export function AppResources({
  project,
  app,
  preview,
}: {
  project: Project;
  app: Project['parts'][number];
  preview: boolean;
}) {
  return (
    <>
      <PageNavigation
        key={`${project.id}/${app.id}`}
        projectId={project.id}
        partId={app.id}
        site={app.kind === 'web'}
        preview={preview}
      />
      {!preview && <ComponentNavigation appId={app.id} />}
    </>
  );
}
