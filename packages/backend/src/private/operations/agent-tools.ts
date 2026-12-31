import type { ToolStep } from '@texivora/core-plugin';
import { Effect } from 'effect';
import { z } from 'zod';
import { AgentTools } from '../../services/agent-tools';
import { Fonts } from '../../services/fonts';
import { SiteHeads } from '../../services/site-heads';
import { Sites } from '../../services/sites';
import { define } from './define';

const projectInput = z.strictObject({ projectId: z.uuid() });
const toolInput = projectInput.extend({ tool: z.string().min(1).max(100) });

const callInput = projectInput.extend({ id: z.uuid() });

/** Publishes what a tool changed, as when someone does the same in Studio. */
const publishAfter = Effect.fnUntraced(function* (
  projectId: string,
  steps: readonly Pick<ToolStep, 'pluginId' | 'kind'>[],
) {
  const heads = yield* SiteHeads;
  const fonts = yield* Fonts;

  if (
    steps.some(
      ({ pluginId, kind }) =>
        heads.changesHeads(pluginId, { kind }) ||
        fonts.changesFonts(pluginId, { kind }),
    )
  ) {
    yield* Sites.use((service) =>
      service.publishProjectAfterSave(projectId, { ifPluginsChanged: true }),
    );
  }
});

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
          tools.map(
            ({
              name,
              title,
              description,
              input,
              files,
              isReadOnly,
              waits,
            }) => ({
              name,
              title,
              description,
              input,
              files: Object.keys(files),
              isReadOnly,
              waits,
            }),
          ),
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
        yield* publishAfter(projectId, steps);

        return answer;
      }),
    ),
  waiting: define
    .member('agent_tools.waiting')
    .input(projectInput)
    .run(({ projectId }) =>
      AgentTools.use((service) => service.listWaiting(projectId)),
    ),
  accept: define
    .member('agent_tool.accept')
    .input(callInput.extend({ seen: z.string().max(100) }))
    .run(({ projectId, ...call }) =>
      AgentTools.use((service) => service.accept(projectId, call)).pipe(
        Effect.andThen(({ steps }) => publishAfter(projectId, steps)),
      ),
    ),
  discard: define
    .member('agent_tool.discard')
    .input(callInput)
    .run(({ projectId, id }) =>
      AgentTools.use((service) => service.discard(projectId, id)),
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
