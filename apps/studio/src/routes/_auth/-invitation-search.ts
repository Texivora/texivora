import { z } from 'zod';

export const invitationSearchSchema = z.object({
  invitation: z.uuid().optional().catch(undefined),
});
