import { z } from 'zod';
import { Members } from '../../services/members';
import { define } from './define';

const listInput = z.strictObject({ workspaceId: z.string().min(1) });
const removeInput = listInput.extend({ userId: z.string().min(1) });

export const members = {
  list: define
    .member('workspace_members.list')
    .input(listInput)
    .run(({ workspaceId }) =>
      Members.use((service) => service.listMembers(workspaceId)),
    ),
  remove: define
    .member('workspace_member.remove')
    .input(removeInput)
    .run(({ workspaceId, userId }) =>
      Members.use((service) => service.removeMember(workspaceId, userId)),
    ),
};
