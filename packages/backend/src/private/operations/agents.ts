import { z } from 'zod';
import { Agents } from '../../services/agents';
import { define } from './define';

const describeInput = z.strictObject({
  id: z.string().max(500),
  scope: z.string().max(500),
});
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
};
