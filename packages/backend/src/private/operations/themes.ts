import { projectTheme } from '@texivora/kernel';
import { Effect } from 'effect';
import { z } from 'zod';
import { Drafts } from '../../services/drafts';
import { Sites } from '../../services/sites';
import { Themes } from '../../services/themes';
import { define } from './define';

const projectInput = z.object({ projectId: z.uuid() }).strict();
const saveInput = projectInput.extend({
  expectedRevision: z
    .number()
    .int()
    .positive()
    .max(Number.MAX_SAFE_INTEGER - 1),
  theme: projectTheme,
  /** What an agent proposed, if the theme has something of it. */
  proposalId: z.uuid().optional(),
});
const websiteInput = projectInput.extend({
  address: z.string().trim().min(1).max(2048),
});

export const themes = {
  get: define
    .member('project_theme.read')
    .input(projectInput)
    .run(({ projectId }) =>
      Themes.use((service) => service.getTheme(projectId)),
    ),
  save: define
    .member('project_theme.save')
    .input(saveInput)
    .run(({ projectId, expectedRevision, theme, proposalId }) =>
      Effect.gen(function* () {
        const saved = proposalId
          ? yield* Drafts.use((service) =>
              service.acceptTheme(
                projectId,
                proposalId,
                expectedRevision,
                theme,
              ),
            )
          : yield* Themes.use((service) =>
              service.saveTheme(projectId, expectedRevision, theme),
            );
        // After the save commits, so a failed publish never loses the save.
        const autoPublish = yield* Sites.use((service) =>
          service.publishProjectAfterSave(projectId),
        );

        return { ...saved, autoPublish };
      }),
    ),
  readWebsite: define
    .member('project_theme.read_website')
    .input(websiteInput)
    .run(({ projectId, address }) =>
      Themes.use((service) => service.readWebsite(projectId, address)),
    ),
};
