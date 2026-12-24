import { z } from 'zod';

/** What a person can let an agent do for them, as OAuth scopes. */
export const agentPermission = z.enum(['projects:read', 'drafts:write']);
export type AgentPermission = z.infer<typeof agentPermission>;

/** The permissions in a scope string, leaving out what only OAuth itself uses. */
export function agentPermissions(scope: string) {
  return agentPermission.options.filter((permission) =>
    scope.split(' ').includes(permission),
  );
}
