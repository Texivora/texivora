import { iconDrawing } from '@texivora/kernel';
import { z } from 'zod';
import { Plugins } from '../../services/plugins';
import {
  iconChange,
  iconsPerFile,
  newPack,
  packContents,
  pluginChanges,
  WorkspacePlugins,
} from '../../services/workspace-plugins';
import { define } from './define';

const projectInput = z.object({ projectId: z.uuid() }).strict();
const installInput = projectInput.extend({ pluginId: z.uuid() });
const dismissInput = z.object({ installId: z.uuid() }).strict();
const removeInput = projectInput.extend({ installationId: z.uuid() });
const startPackInput = projectInput.extend({ pack: newPack });
const pluginInput = projectInput.extend({ pluginId: z.uuid() });
const storeIconsInput = pluginInput.extend({
  file: z.number().int().min(0),
  icons: z
    .record(z.string(), iconDrawing)
    .refine((icons) => Object.keys(icons).length <= iconsPerFile),
});
const readIconsInput = pluginInput.extend({
  file: z.number().int().min(0),
});
const startChangeInput = pluginInput.extend({ change: iconChange });
const changeInput = pluginInput.extend({ changes: pluginChanges });
const finishPackInput = pluginInput.extend({ contents: packContents });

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
  dismiss: define
    .member('project_plugin.dismiss')
    .input(dismissInput)
    .run(({ installId }) =>
      Plugins.use((service) => service.dismissInstall(installId)),
    ),
  startPack: define
    .member('workspace_plugin.start_pack')
    .input(startPackInput)
    .run(({ projectId, pack }) =>
      WorkspacePlugins.use((service) => service.startPack(projectId, pack)),
    ),
  readIcons: define
    .member('workspace_plugin.read_icons')
    .input(readIconsInput)
    .run(({ projectId, pluginId, file }) =>
      WorkspacePlugins.use((service) =>
        service.readIcons(projectId, pluginId, file),
      ),
    ),
  startIconChange: define
    .member('workspace_plugin.start_icon_change')
    .input(startChangeInput)
    .run(({ projectId, pluginId, change }) =>
      WorkspacePlugins.use((service) =>
        service.startIconChange(projectId, pluginId, change),
      ),
    ),
  storeIcons: define
    .member('workspace_plugin.store_icons')
    .input(storeIconsInput)
    .run(({ projectId, pluginId, ...content }) =>
      WorkspacePlugins.use((service) =>
        service.storeIcons(projectId, pluginId, content),
      ),
    ),
  finishPack: define
    .member('workspace_plugin.finish_pack')
    .input(finishPackInput)
    .run(({ projectId, pluginId, contents }) =>
      WorkspacePlugins.use((service) =>
        service.finishPack(projectId, pluginId, contents),
      ),
    ),
  change: define
    .member('workspace_plugin.change')
    .input(changeInput)
    .run(({ projectId, pluginId, changes }) =>
      WorkspacePlugins.use((service) =>
        service.changePlugin(projectId, pluginId, changes),
      ),
    ),
  delete: define
    .member('workspace_plugin.delete')
    .input(pluginInput)
    .run(({ projectId, pluginId }) =>
      WorkspacePlugins.use((service) =>
        service.deletePlugin(projectId, pluginId),
      ),
    ),
  remove: define
    .member('project_plugin.remove')
    .input(removeInput)
    .run(({ projectId, installationId }) =>
      Plugins.use((service) => service.removePlugin(projectId, installationId)),
    ),
};
