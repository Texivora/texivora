import { Effect } from 'effect';
import { z } from 'zod';
import { AgentTools } from '../../services/agent-tools';
import { Fonts } from '../../services/fonts';
import { SiteHeads } from '../../services/site-heads';
import { Sites } from '../../services/sites';
import { define } from './define';

const projectInput = z.strictObject({ projectId: z.uuid() });
const toolInput = projectInput.extend({ tool: z.string().min(1).max(100) });

export const agentTools = {
  parts: define
    .member('agent_tools.parts')
    .input(projectInput)
    .run(({ projectId }) =>
      AgentTools.use((service) => service.listParts(projectId)),
    ),
  list: define
    .member('agent_tools.list')
    .input(projectInput)
    .run(({ projectId }) =>
      AgentTools.use((service) => service.list(projectId)).pipe(
        Effect.map((tools) =>
          tools.map(({ steps: _, files, ...tool }) => ({
            ...tool,
            files: Object.keys(files),
          })),
        ),
      ),
    ),
  call: define
    .member('agent_tool.call')
    .input(toolInput.extend({ input: z.record(z.string(), z.unknown()) }))
    .run(({ projectId, tool, input }) =>
      Effect.gen(function* () {
        const { steps, ...answer } = yield* AgentTools.use((service) =>
          service.call(projectId, tool, input),
        );
        const heads = yield* SiteHeads;
        const fonts = yield* Fonts;

        // As when someone does the same in Studio.
        if (
          steps.some(
            ({ pluginId, kind }) =>
              heads.changesHeads(pluginId, { kind }) ||
              fonts.changesFonts(pluginId, { kind }),
          )
        ) {
          yield* Sites.use((service) =>
            service.publishProjectAfterSave(projectId, {
              ifPluginsChanged: true,
            }),
          );
        }

        return answer;
      }),
    ),
  prepareUpload: define
    .member('agent_tool.prepare_upload')
    .input(toolInput.extend({ value: z.string().min(1).max(40) }))
    .run(({ projectId, tool, value }) =>
      AgentTools.use((service) =>
        service.prepareUpload(projectId, tool, value),
      ),
    ),
};
