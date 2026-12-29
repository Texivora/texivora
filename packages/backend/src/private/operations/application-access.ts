import { projectRole } from '@texivora/kernel';
import { z } from 'zod';
import { Sharing } from '../../services/sharing';
import { define } from './define';

/** A role that every workspace has, or the ID of one that it made itself. */
export const assignableRole = z.union([projectRole, z.uuid()]);

const listInput = z.object({ applicationId: z.string().min(1) });
const revokeInput = z
  .object({
    applicationId: z.string().min(1),
    userId: z.string().optional(),
    invitationId: z.string().optional(),
  })
  .refine((value) => Boolean(value.userId) !== Boolean(value.invitationId));
const roleInput = z.object({
  applicationId: z.string().min(1),
  userId: z.string().min(1),
  role: assignableRole,
});

export const applicationAccess = {
  list: define
    .member('application_access.list')
    .input(listInput)
    .run(({ applicationId }) =>
      Sharing.use((service) => service.listAccess(applicationId)),
    ),
  revoke: define
    .member('application_access.revoke')
    .input(revokeInput)
    .run(({ applicationId, ...target }) =>
      Sharing.use((service) => service.revoke(applicationId, target)),
    ),
  role: define
    .member('application_access.role')
    .input(roleInput)
    .run(({ applicationId, userId, role }) =>
      Sharing.use((service) => service.changeRole(applicationId, userId, role)),
    ),
};
