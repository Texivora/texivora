import { z } from 'zod';

/**
 * What a person's agent does with its work: it always waits in a draft, it
 * waits unless the person asks for more in their request, or it is saved.
 */
export const agentAccess = z.enum(['draft', 'ask', 'direct']);
export type AgentAccess = z.infer<typeof agentAccess>;

export const defaultAgentAccess: AgentAccess = 'ask';
