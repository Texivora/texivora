import { lockedGroups } from '@texivora/kernel';
import { z } from 'zod';
import { Locks } from '../../services/locks';
import { define } from './define';

const listInput = z.strictObject({ projectId: z.uuid() });
const elementInput = listInput.extend({
  /** The page or the component that the element is in. */
  resourceId: z.uuid(),
  elementId: z.string().min(1).max(100),
});
const setInput = elementInput.extend({ groups: lockedGroups });

export const locks = {
  list: define
    .member('locks.list')
    .input(listInput)
    .run(({ projectId }) =>
      Locks.use((service) => service.listLocks(projectId)),
    ),
  set: define
    .member('lock.set')
    .input(setInput)
    .run(({ projectId, ...lock }) =>
      Locks.use((service) => service.setLock(projectId, lock)),
    ),
  lift: define
    .member('lock.lift')
    .input(elementInput)
    .run(({ projectId, ...lock }) =>
      Locks.use((service) => service.liftLock(projectId, lock)),
    ),
};
