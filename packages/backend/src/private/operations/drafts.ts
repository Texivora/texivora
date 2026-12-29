import { AppDraftError, projectTheme } from '@texivora/kernel';
import { Effect } from 'effect';
import { z } from 'zod';
import { requireApplying } from '../../services/agent-access';
import { AppDrafts } from '../../services/app-drafts';
import { AppEdits } from '../../services/app-edits';
import { Drafts } from '../../services/drafts';
import { define } from './define';

const projectInput = z.strictObject({ projectId: z.uuid() });
const checkInput = projectInput.extend({ theme: projectTheme });
const proposeInput = checkInput.extend({ revision: z.int().positive() });
const readInput = projectInput.extend({ id: z.uuid() });
const applyInput = projectInput.extend({
  draftId: z.uuid(),
  /** What the person wrote that asks for it. */
  requested: z.string().trim().min(1).max(500).optional(),
});

/** Work an agent proposes, for the person it works for to look at. */
export const drafts = {
  apply: define
    .member('draft.apply')
    .input(applyInput)
    .run(({ projectId, draftId, requested }) =>
      Effect.gen(function* () {
        const applying = yield* requireApplying(projectId, requested);
        const kind = yield* Drafts.use((service) =>
          service.kindOf(projectId, draftId),
        );

        switch (kind) {
          case 'theme':
            return yield* Drafts.use((service) =>
              service.applyTheme(projectId, draftId, applying),
            );
          case 'app':
            return yield* AppDrafts.use((service) =>
              service.applyDraft(projectId, draftId, applying),
            );
          case 'edits':
            return yield* AppEdits.use((service) =>
              service.applyEdits(projectId, draftId, applying),
            );
          default:
            return yield* Effect.fail(new AppDraftError({ reason: 'missing' }));
        }
      }),
    ),
  checkTheme: define
    .member('theme_draft.check')
    .input(checkInput)
    .run(({ projectId, theme }) =>
      Drafts.use((service) => service.checkTheme(projectId, theme)),
    ),
  proposeTheme: define
    .member('theme_draft.propose')
    .input(proposeInput)
    .run(({ projectId, revision, theme }) =>
      Drafts.use((service) => service.proposeTheme(projectId, revision, theme)),
    ),
  askForTheme: define
    .member('theme_draft.prompt')
    .input(projectInput)
    .run(({ projectId }) =>
      Drafts.use((service) => service.askForTheme(projectId)),
    ),
  latestTheme: define
    .member('theme_draft.latest')
    .input(projectInput)
    .run(({ projectId }) =>
      Drafts.use((service) => service.latestTheme(projectId)),
    ),
  readTheme: define
    .member('theme_draft.read')
    .input(readInput)
    .run(({ projectId, id }) =>
      Drafts.use((service) => service.readTheme(projectId, id)),
    ),
  discardTheme: define
    .member('theme_draft.discard')
    .input(readInput)
    .run(({ projectId, id }) =>
      Drafts.use((service) => service.discardTheme(projectId, id)),
    ),
};
