import { z } from 'zod';
import { Plugins } from '../../services/plugins';
import { define } from './define';

const projectInput = z.object({ projectId: z.uuid() }).strict();
const installInput = projectInput.extend({ pluginId: z.uuid() });
const removeInput = projectInput.extend({ installationId: z.uuid() });

export const plugins = {
  list: define
    .member('project_plugins.list')
    .input(projectInput)
    .run(({ projectId }) =>
      Plugins.use((service) => service.listPlugins(projectId)),
    ),
  install: define
    .member('project_plugin.install')
    .input(installInput)
    .run(({ projectId, pluginId }) =>
      Plugins.use((service) => service.installPlugin(projectId, pluginId)),
    ),
  remove: define
    .member('project_plugin.remove')
    .input(removeInput)
    .run(({ projectId, installationId }) =>
      Plugins.use((service) => service.removePlugin(projectId, installationId)),
    ),
};
