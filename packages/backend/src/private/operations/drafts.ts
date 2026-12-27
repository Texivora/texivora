import { projectTheme } from '@texivora/kernel';
import { z } from 'zod';
import { Drafts } from '../../services/drafts';
import { define } from './define';

const projectInput = z.strictObject({ projectId: z.uuid() });
const checkInput = projectInput.extend({ theme: projectTheme });
const proposeInput = checkInput.extend({ revision: z.int().positive() });
const readInput = projectInput.extend({ id: z.uuid() });

/** Work an agent proposes, for the person it works for to look at. */
export const drafts = {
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
