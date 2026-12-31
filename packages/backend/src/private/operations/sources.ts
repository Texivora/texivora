import { sourceQuestion } from '@texivora/editor-plugin';
import { z } from 'zod';
import { SourceAnswers } from '../../services/source-answers';
import { define } from './define';

const name = z.string().max(100);

const askInput = sourceQuestion.extend({
  projectId: z.uuid(),
  source: z.strictObject({ plugin: name, author: name, key: name }),
});

/** What plugins find out for values on pages. */
export const sources = {
  ask: define
    .member('value_source.ask')
    .input(askInput)
    .run(({ projectId, ...asked }) =>
      SourceAnswers.use((service) => service.readAnswer(projectId, asked)),
    ),
};
