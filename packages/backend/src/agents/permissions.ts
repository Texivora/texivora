import { z } from 'zod';

/** What a person can let an agent do for them, as OAuth scopes. */
export const agentPermission = z.enum([
  'projects:read',
  'drafts:write',
  'tools:use',
]);
export type AgentPermission = z.infer<typeof agentPermission>;

/** The servers that agents connect to, with what each needs and offers. */
export const agentServers = {
  /** Texivora's own tools, for all projects of a person. */
  texivora: {
    path: '/mcp',
    required: ['projects:read'],
    offered: ['projects:read', 'drafts:write'],
  },
  /** The tools that each project has, at an address of its own below this. */
  projects: {
    path: '/tools',
    required: ['tools:use'],
    offered: ['tools:use'],
  },
} satisfies Record<
  string,
  { path: string; required: AgentPermission[]; offered: AgentPermission[] }
>;
export type AgentServer = keyof typeof agentServers;

/** The permissions in a scope string, leaving out what only OAuth itself uses. */
export function agentPermissions(scope: string) {
  return agentPermission.options.filter((permission) =>
    scope.split(' ').includes(permission),
  );
}
