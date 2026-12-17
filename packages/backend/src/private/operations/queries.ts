import { itemEnvironment, partId } from '@texivora/kernel';
import { maximumQueryLength } from '@texivora/queries';
import { z } from 'zod';
import { maximumPreviewSteps, Queries } from '../../services/queries';
import { define } from './define';

const partInput = z.object({ projectId: z.uuid(), partId }).strict();
const queryText = z.string().max(maximumQueryLength);

export const queries = {
  preview: define
    .member('query.preview')
    .input(
      partInput.extend({
        query: queryText,
        environment: itemEnvironment.default('development'),
        // Values to try the query's parameters with, by name.
        parameters: z
          .record(z.string().max(64), z.string().max(1000))
          .refine((values) => Object.keys(values).length <= 20, {
            message: 'Give values for 20 parameters or fewer.',
          })
          .default({}),
        // The query up to each step of a visual query, to count its rows.
        steps: z.array(queryText).max(maximumPreviewSteps).default([]),
      }),
    )
    .run(({ projectId, partId, ...input }) =>
      Queries.use((service) => service.previewQuery(projectId, partId, input)),
    ),
};
