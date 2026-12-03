import { Effect } from 'effect';
import { Feedback } from '../../feedback/feedback';
import { define } from './define';

export const feedback = {
  getAccess: define
    .member('feedback_access.read')
    .run(() =>
      Feedback.use((service) =>
        service.isAllowed.pipe(Effect.map((isAllowed) => ({ isAllowed }))),
      ),
    ),
};
