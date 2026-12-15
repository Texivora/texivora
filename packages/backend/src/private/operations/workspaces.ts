import { canvasView, linkTarget, workspaceInput } from '@texivora/kernel';
import { z } from 'zod';
import { Workspaces } from '../../services/workspaces';
import { define } from './define';
import { searchQuery } from './input';

const searchInput = z.object({ query: searchQuery });
const saveInput = z.object({
  id: z.string().optional(),
  value: workspaceInput,
});
const deleteInput = z.object({ id: z.string().min(1) });
const canvasViewInput = z
  .object({ id: z.string().min(1), canvasView: canvasView.nullable() })
  .strict();
const linkTargetInput = z
  .object({ id: z.string().min(1), linkTarget: linkTarget.nullable() })
  .strict();

export const workspaces = {
  list: define
    .member('workspaces.list')
    .run(() => Workspaces.use((service) => service.listWorkspaces())),
  search: define
    .member('workspaces.list')
    .input(searchInput)
    .run(({ query }) =>
      Workspaces.use((service) => service.listWorkspaces(query)),
    ),
  save: define
    .member('workspace.save')
    .input(saveInput)
    .run(({ id, value }) =>
      Workspaces.use((service) => service.saveWorkspace(value, id)),
    ),
  canvasView: define
    .member('workspace.canvas_view')
    .input(canvasViewInput)
    .run(({ id, canvasView }) =>
      Workspaces.use((service) => service.setCanvasView(id, canvasView)),
    ),
  linkTarget: define
    .member('workspace.link_target')
    .input(linkTargetInput)
    .run(({ id, linkTarget }) =>
      Workspaces.use((service) => service.setLinkTarget(id, linkTarget)),
    ),
  delete: define
    .member('workspace.delete')
    .input(deleteInput)
    .run(({ id }) => Workspaces.use((service) => service.deleteWorkspace(id))),
};
