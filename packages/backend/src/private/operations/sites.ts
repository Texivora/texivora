import { z } from 'zod';
import { Sites } from '../../services/sites';
import { define } from './define';

const projectInput = z.object({ projectId: z.uuid() }).strict();
// The kernel schema validates the slug, so a stored slug can be reused.
const publishInput = projectInput.extend({
  siteSlug: z.string().optional(),
  // Omitted keeps the current setting.
  autoPublish: z.boolean().optional(),
});
const autoPublishInput = projectInput.extend({ autoPublish: z.boolean() });

export const sites = {
  publish: define
    .member('project.publish')
    .input(publishInput)
    .run(({ projectId, ...input }) =>
      Sites.use((service) => service.publish(projectId, input)),
    ),
  autoPublish: define
    .member('project.auto_publish')
    .input(autoPublishInput)
    .run(({ projectId, autoPublish }) =>
      Sites.use((service) => service.setAutoPublish(projectId, autoPublish)),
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
