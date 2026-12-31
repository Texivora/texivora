import { useParams } from '@tanstack/react-router';
import { selectedWebApp } from '../-utils/parts';
import { useOpenProject } from './project-access';

/**
 * The Web app whose site is shown: the open one, or the project's first where
 * none is, such as in what Publish opens.
 */
export function useSiteApp() {
  const { projectId = '', partId = '' } = useParams({ strict: false });
  const project = useOpenProject();
  const app = project && selectedWebApp(project.parts, partId || undefined);

  return { projectId, partId: app?.id ?? partId };
}
