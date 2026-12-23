import { projectTheme } from '@texivora/kernel';
import { Effect } from 'effect';
import { z } from 'zod';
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
    .run(({ projectId, expectedRevision, theme }) =>
      Effect.gen(function* () {
        const saved = yield* Themes.use((service) =>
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
