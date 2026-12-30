import {
  iconChange,
  iconPackContents,
  iconsPerFile,
  newIconPack,
} from '@texivora/icons-plugin';
import { iconDrawing } from '@texivora/kernel';
import { Effect } from 'effect';
import { z } from 'zod';
import { Fonts } from '../../services/fonts';
import { IconPacks } from '../../services/icon-packs';
import { OpenPacks } from '../../services/open-packs';
import { PluginServers } from '../../services/plugin-servers';
import { Plugins } from '../../services/plugins';
import { SiteHeads } from '../../services/site-heads';
import { Sites } from '../../services/sites';
import {
  pluginChanges,
  WorkspacePlugins,
} from '../../services/workspace-plugins';
import { define } from './define';

const projectInput = z.object({ projectId: z.uuid() }).strict();
const installInput = projectInput.extend({ pluginId: z.uuid() });
/** The plugin checks its own request, since only it knows what it takes. */
const runInput = projectInput.extend({
  /** The name of one that every workspace has. */
  pluginId: z.string().min(1).max(100),
  request: z.unknown(),
});
const workspaceRunInput = runInput
  .omit({ projectId: true })
  .extend({ workspaceId: z.uuid() });
const findInput = projectInput.extend({
  search: z.string().trim().max(60).optional(),
  icon: z.string().trim().min(1).max(60).optional(),
});
/** One that the workspace has, or where an open pack is copied from. */
const addInput = projectInput.extend({
  pluginId: z.union([z.uuid(), newIconPack.shape.origin.unwrap()]),
});
const removeInput = projectInput.extend({ installationId: z.uuid() });
const startPackInput = projectInput.extend({ pack: newIconPack });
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
const finishPackInput = pluginInput.extend({ contents: iconPackContents });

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
  run: define
    .member('plugin.run')
    .input(runInput)
    .run(({ projectId, pluginId, request }) =>
      Effect.gen(function* () {
        const answer = yield* PluginServers.use((service) =>
          service.run(projectId, pluginId, request),
        );
        const heads = yield* SiteHeads;
        const fonts = yield* Fonts;

        // After it is saved, so a failed publish never loses that.
        const autoPublish =
          heads.changesHeads(pluginId, request) ||
          fonts.changesFonts(pluginId, request)
            ? yield* Sites.use((service) =>
                service.publishProjectAfterSave(projectId, {
                  ifPluginsChanged: true,
                }),
              )
            : [];

        return { answer, autoPublish };
      }),
    ),
  runForWorkspace: define
    .member('plugin.run_for_workspace')
    .input(workspaceRunInput)
    .run(({ workspaceId, pluginId, request }) =>
      PluginServers.use((service) =>
        service.runForWorkspace(workspaceId, pluginId, request),
      ),
    ),
  installForWorkspace: define
    .member('workspace_plugin.install')
    .input(installInput)
    .run(({ projectId, pluginId }) =>
      Plugins.use((service) =>
        service.installForWorkspace(projectId, pluginId),
      ),
    ),
  find: define
    .member('project_plugins.find')
    .input(findInput)
    .run(({ projectId, ...wanted }) =>
      OpenPacks.use((service) => service.find(projectId, wanted)),
    ),
  add: define
    .member('project_plugin.add')
    .input(addInput)
    .run(({ projectId, pluginId }) =>
      OpenPacks.use((service) => service.add(projectId, pluginId)),
    ),
  startPack: define
    .member('workspace_plugin.start_pack')
    .input(startPackInput)
    .run(({ projectId, pack }) =>
      IconPacks.use((service) => service.startPack(projectId, pack)),
    ),
  readIcons: define
    .member('workspace_plugin.read_icons')
    .input(readIconsInput)
    .run(({ projectId, pluginId, file }) =>
      IconPacks.use((service) => service.readIcons(projectId, pluginId, file)),
    ),
  startIconChange: define
    .member('workspace_plugin.start_icon_change')
    .input(startChangeInput)
    .run(({ projectId, pluginId, change }) =>
      IconPacks.use((service) =>
        service.startIconChange(projectId, pluginId, change),
      ),
    ),
  storeIcons: define
    .member('workspace_plugin.store_icons')
    .input(storeIconsInput)
    .run(({ projectId, pluginId, ...content }) =>
      IconPacks.use((service) =>
        service.storeIcons(projectId, pluginId, content),
      ),
    ),
  finishPack: define
    .member('workspace_plugin.finish_pack')
    .input(finishPackInput)
    .run(({ projectId, pluginId, contents }) =>
      IconPacks.use((service) =>
        service.finishPack(projectId, pluginId, contents),
      ),
    ),
  discardPack: define
    .member('workspace_plugin.discard_pack')
    .input(pluginInput)
    .run(({ projectId, pluginId }) =>
      IconPacks.use((service) => service.discardPack(projectId, pluginId)),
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
