import { z } from 'zod';
import { Sites } from '../../services/sites';
import { define } from './define';

// Publishing acts on one Web app of the project.
const appInput = z.object({ projectId: z.uuid(), partId: z.uuid() }).strict();
// The kernel schema validates the slug, so a stored slug can be reused.
const publishInput = appInput.extend({
  siteSlug: z.string().optional(),
  // Omitted keeps the current setting.
  autoPublish: z.boolean().optional(),
});
const addressInput = appInput.extend({ siteSlug: z.string() });
const autoPublishInput = appInput.extend({ autoPublish: z.boolean() });
const releasesInput = appInput.extend({
  // The newest releases to list; the dialog shows a few, the releases page all.
  limit: z.number().int().min(1).max(500).optional(),
});
const releaseInput = appInput.extend({ releaseId: z.uuid() });

export const sites = {
  publish: define
    .member('project.publish')
    .input(publishInput)
    .run(({ projectId, partId, ...input }) =>
      Sites.use((service) => service.publish(projectId, partId, input)),
    ),
  changeAddress: define
    .member('project.change_address')
    .input(addressInput)
    .run(({ projectId, partId, siteSlug }) =>
      Sites.use((service) =>
        service.changeAddress(projectId, partId, siteSlug),
      ),
    ),
  autoPublish: define
    .member('project.auto_publish')
    .input(autoPublishInput)
    .run(({ projectId, partId, autoPublish }) =>
      Sites.use((service) =>
        service.setAutoPublish(projectId, partId, autoPublish),
      ),
    ),
  // For a save that reads a lot itself. A Worker can only make so many queries
  // in one request, so its site is published in the next one.
  publishSaved: define
    .member('project.publish_saved')
    .input(appInput)
    .run(({ projectId, partId }) =>
      Sites.use((service) => service.publishAfterSave(projectId, partId)),
    ),
  unpublish: define
    .member('project.unpublish')
    .input(appInput)
    .run(({ projectId, partId }) =>
      Sites.use((service) => service.unpublish(projectId, partId)),
    ),
  releases: define
    .member('project_releases.list')
    .input(releasesInput)
    .run(({ projectId, partId, limit }) =>
      Sites.use((service) => service.listReleases(projectId, partId, limit)),
    ),
  usingField: define
    .member('project_releases.using_field')
    .input(
      z
        .object({
          projectId: z.uuid(),
          collectionId: z.uuid(),
          fieldId: z.uuid(),
        })
        .strict(),
    )
    .run(({ projectId, collectionId, fieldId }) =>
      Sites.use((service) =>
        service.releasesUsingField(projectId, collectionId, fieldId),
      ),
    ),
  restore: define
    .member('project_release.restore')
    .input(releaseInput)
    .run(({ projectId, partId, releaseId }) =>
      Sites.use((service) =>
        service.restoreRelease(projectId, partId, releaseId),
      ),
    ),
  read: define
    .member('project_release.read')
    .input(releaseInput)
    .run(({ projectId, partId, releaseId }) =>
      Sites.use((service) => service.readRelease(projectId, partId, releaseId)),
    ),
};
