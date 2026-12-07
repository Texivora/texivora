import { z } from 'zod';
import { Plugins } from '../../services/plugins';
import { define } from './define';

const applicationInput = z.object({ applicationId: z.uuid() }).strict();
const installInput = applicationInput.extend({
  pluginId: z.uuid(),
  version: z.string().min(1),
  artifactDigest: z.string().min(1),
  permissions: z
    .object({ read: z.literal(true), write: z.literal(true) })
    .strict(),
});

export const plugins = {
  list: define
    .member('plugins.list')
    .input(applicationInput)
    .run(({ applicationId }) =>
      Plugins.use((service) => service.listPlugins(applicationId)),
    ),
  install: define
    .member('plugin.install')
    .input(installInput)
    .run((input) => Plugins.use((service) => service.installPlugin(input))),
};
