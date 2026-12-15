import { canvasView, linkTarget, projectInput } from '@texivora/kernel';
import { z } from 'zod';
import { Projects } from '../../services/projects';
import { define } from './define';

const createInput = z
  .object({ workspaceId: z.uuid(), value: projectInput })
  .strict();
const canvasViewInput = z
  .object({ id: z.uuid(), canvasView: canvasView.nullable() })
  .strict();
const linkTargetInput = z
  .object({ id: z.uuid(), linkTarget: linkTarget.nullable() })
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
  canvasView: define
    .member('project.canvas_view')
    .input(canvasViewInput)
    .run(({ id, canvasView }) =>
      Projects.use((service) => service.setCanvasView(id, canvasView)),
    ),
  linkTarget: define
    .member('project.link_target')
    .input(linkTargetInput)
    .run(({ id, linkTarget }) =>
      Projects.use((service) => service.setLinkTarget(id, linkTarget)),
    ),
};
