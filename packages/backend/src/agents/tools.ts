import { createMcpHandler, McpServer } from '@modelcontextprotocol/server';
import { roleAllows } from '@texivora/kernel';
import { z } from 'zod';
import type { OperationCalls } from '../private/operations/calls';

/**
 * The tools an agent gets. Each calls the operations Studio uses, as the
 * person who connected the agent, so what they may do is checked every time.
 * An operation without a tool here is out of an agent's reach.
 */
function createAgentServer(operations: OperationCalls) {
  const server = new McpServer({ name: 'texivora', version: '1.0.0' });

  server.registerTool(
    'list_projects',
    {
      title: 'List projects',
      description:
        'Lists the Texivora projects this person can design in, with the ID other tools need.',
      inputSchema: z.strictObject({}),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async () => {
      const projects = await operations.projects.list();

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              projects
                .filter(({ role }) => roleAllows(role, 'design'))
                .map(({ id, name, description }) => ({
                  id,
                  name,
                  description,
                })),
            ),
          },
        ],
      };
    },
  );

  return server;
}

/** Answers one verified request from an agent. */
export function answerAgent(request: Request, operations: OperationCalls) {
  // Agents still speak the protocol from before 2026-07-28, so both are served.
  return createMcpHandler(() => createAgentServer(operations)).fetch(request);
}
