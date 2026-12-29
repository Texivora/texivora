import { z } from 'zod';

/**
 * What a person's agent does with its work: it always waits in a draft, it
 * waits unless the person asks for more in their request, or it is saved.
 */
export const agentAccess = z.enum(['draft', 'ask', 'direct']);
export type AgentAccess = z.infer<typeof agentAccess>;

export const defaultAgentAccess: AgentAccess = 'ask';

/**
 * How an agent works in a project: the project's choice, else the
 * workspace's, else that of the person it works for.
 */
export function agentAccessIn(choices: {
  project: AgentAccess | null;
  workspace: AgentAccess | null;
  person: AgentAccess | null;
}) {
  return (
    choices.project ?? choices.workspace ?? choices.person ?? defaultAgentAccess
  );
}
