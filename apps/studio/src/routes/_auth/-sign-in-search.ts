import { z } from 'zod';

/**
 * `request` is there when an agent sent the person here to connect it. It is the
 * agent's request as the backend signed it, and goes back unchanged.
 */
export const signInSearchSchema = z.object({
  invitation: z.uuid().optional().catch(undefined),
  request: z.string().optional().catch(undefined),
});
