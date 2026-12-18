import { componentsDocument } from '@texivora/kernel';
import { z } from 'zod';
import { Components } from '../../services/components';
import { define } from './define';

const projectInput = z.object({ projectId: z.uuid() }).strict();
const saveInput = projectInput.extend({
  // 0 for a project that has not saved components yet.
  expectedRevision: z
    .number()
    .int()
    .nonnegative()
    .max(Number.MAX_SAFE_INTEGER - 1),
  components: componentsDocument,
  // Saved by Studio on its own rather than by hand.
  autosave: z.boolean().optional(),
});

export const components = {
  get: define
    .member('project_components.read')
    .input(projectInput)
    .run(({ projectId }) =>
      Components.use((service) => service.getComponents(projectId)),
    ),
  save: define
    .member('project_components.save')
    .input(saveInput)
    .run(({ projectId, expectedRevision, components, autosave }) =>
      Components.use((service) =>
        service.saveComponents(
          projectId,
          expectedRevision,
          components,
          autosave,
        ),
      ),
    ),
};
