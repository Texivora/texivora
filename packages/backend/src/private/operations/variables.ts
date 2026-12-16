import { variablesDocument } from '@texivora/kernel';
import { z } from 'zod';
import { Variables } from '../../services/variables';
import { define } from './define';

const projectInput = z.object({ projectId: z.uuid() }).strict();
const saveInput = projectInput.extend({
  // 0 for a project that has not saved variables yet.
  expectedRevision: z
    .number()
    .int()
    .nonnegative()
    .max(Number.MAX_SAFE_INTEGER - 1),
  variables: variablesDocument,
});

export const variables = {
  get: define
    .member('project_variables.read')
    .input(projectInput)
    .run(({ projectId }) =>
      Variables.use((service) => service.getVariables(projectId)),
    ),
  save: define
    .member('project_variables.save')
    .input(saveInput)
    .run(({ projectId, expectedRevision, variables }) =>
      Variables.use((service) =>
        service.saveVariables(projectId, expectedRevision, variables),
      ),
    ),
};
