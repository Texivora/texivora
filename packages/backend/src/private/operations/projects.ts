import { projectInput, projectType } from '@texivora/kernel';
import { z } from 'zod';
import { Projects } from '../../services/projects';
import { define } from './define';

const createInput = z
  .object({ workspaceId: z.uuid(), value: projectInput })
  .strict();
const changeTypeInput = z
  .object({
    id: z.uuid(),
    expectedRevision: z.number().int().positive(),
    type: projectType,
  })
  .strict();

export const projects = {
  list: define
    .member('projects.list')
    .run(() => Projects.use((service) => service.listProjects())),
  create: define
    .member('project.create')
    .input(createInput)
    .run(({ workspaceId, value }) =>
      Projects.use((service) => service.createProject(workspaceId, value)),
    ),
  changeType: define
    .member('project.change_type')
    .input(changeTypeInput)
    .run(({ id, expectedRevision, type }) =>
      Projects.use((service) =>
        service.changeProjectType(id, expectedRevision, type),
      ),
    ),
};
