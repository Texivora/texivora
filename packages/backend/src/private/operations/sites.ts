import { z } from 'zod';
import { Sites } from '../../services/sites';
import { define } from './define';

const projectInput = z.object({ projectId: z.uuid() }).strict();
// The kernel schema validates the slug, so a stored slug can be reused.
const publishInput = projectInput.extend({ siteSlug: z.string().optional() });

export const sites = {
  publish: define
    .member('project.publish')
    .input(publishInput)
    .run(({ projectId, siteSlug }) =>
      Sites.use((service) => service.publish(projectId, { siteSlug })),
    ),
  unpublish: define
    .member('project.unpublish')
    .input(projectInput)
    .run(({ projectId }) =>
      Sites.use((service) => service.unpublish(projectId)),
    ),
  releases: define
    .member('project_releases.list')
    .input(projectInput)
    .run(({ projectId }) =>
      Sites.use((service) => service.listReleases(projectId)),
    ),
};
