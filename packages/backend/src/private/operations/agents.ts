import { agentAccess } from '@texivora/kernel';
import { z } from 'zod';
import { AgentSaves } from '../../services/agent-saves';
import { Agents } from '../../services/agents';
import { define } from './define';

const describeInput = z.strictObject({
  id: z.string().max(500),
  scope: z.string().max(500),
});
const accessInput = z.strictObject({ access: agentAccess });
const overrideInput = z.strictObject({
  id: z.string().min(1).max(500),
  /** Null follows the level above. */
  access: agentAccess.nullable(),
});
const clearSaveInput = z.strictObject({ id: z.uuid() });
const disconnectInput = z.strictObject({ id: z.string().min(1).max(500) });

export const agents = {
  list: define
    .member('agents.list')
    .run(() => Agents.use((service) => service.list())),
  describe: define
    .member('agent.read')
    .input(describeInput)
    .run(({ id, scope }) =>
      Agents.use((service) => service.describe(id, scope)),
    ),
  disconnect: define
    .member('agent.disconnect')
    .input(disconnectInput)
    .run(({ id }) => Agents.use((service) => service.disconnect(id))),
  clearSave: define
    .member('agent_save.clear')
    .input(clearSaveInput)
    .run(({ id }) => AgentSaves.use((service) => service.clear(id))),
  setAccess: define
    .member('agent.access')
    .input(accessInput)
    .run(({ access }) => Agents.use((service) => service.setAccess(access))),
  setWorkspaceAccess: define
    .member('workspace.agent_access')
    .input(overrideInput)
    .run(({ id, access }) =>
      Agents.use((service) => service.setWorkspaceAccess(id, access)),
    ),
  setProjectAccess: define
    .member('project.agent_access')
    .input(overrideInput)
    .run(({ id, access }) =>
      Agents.use((service) => service.setProjectAccess(id, access)),
    ),
};
