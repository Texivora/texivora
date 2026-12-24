import { createMcpHandler, McpServer } from '@modelcontextprotocol/server';
import { projectTheme, roleAllows } from '@texivora/kernel';
import { z } from 'zod';
import type { OperationCalls } from '../private/operations/calls';
import type { AgentPermission } from './permissions';

const noInput = z.strictObject({});
const projectInput = z.strictObject({
  projectId: z.uuid().describe('The project’s ID, from list_projects.'),
});
const checkInput = projectInput.extend({
  theme: projectTheme.describe('The whole theme, as read_theme gives it.'),
});
const proposeInput = checkInput.extend({
  revision: z
    .int()
    .positive()
    .describe('The revision read_theme gave, which the changes start from.'),
});

/** Only reads what is in Texivora. */
const readOnly = { readOnlyHint: true, openWorldHint: false };

/** A tool's answer, which agents read as text. */
function answer(value: unknown) {
  return { content: [{ type: 'text' as const, text: JSON.stringify(value) }] };
}

/**
 * The tools an agent gets. Each calls the operations Studio uses, as the
 * person who connected the agent, so what they may do is checked every time.
 * An operation without a tool here is out of an agent's reach. One that writes
 * must put the agent in its audit event.
 */
function createAgentServer(
  operations: OperationCalls,
  permissions: AgentPermission[],
) {
  const server = new McpServer({ name: 'texivora', version: '1.0.0' });

  server.registerTool(
    'list_projects',
    {
      title: 'List projects',
      description:
        'Lists the Texivora projects this person can design in, with the ID other tools need.',
      inputSchema: noInput,
      annotations: readOnly,
    },
    async () => {
      const projects = await operations.projects.list();

      return answer(
        projects
          .filter(({ role }) => roleAllows(role, 'design'))
          .map(({ id, name, description }) => ({ id, name, description })),
      );
    },
  );

  server.registerTool(
    'read_theme',
    {
      title: 'Read a theme',
      description:
        'Reads a project’s saved theme: its colors, each with a light and a dark value, spacing, corner radii and text styles, all in pixels. Pages use these tokens by ID. A role says what a token is for, such as the page’s background.',
      inputSchema: projectInput,
      annotations: readOnly,
    },
    async ({ projectId }) => {
      const { revision, theme } = await operations.themes.get({ projectId });

      return answer({ revision, theme });
    },
  );

  server.registerTool(
    'check_theme',
    {
      title: 'Check a theme',
      description:
        'Checks a theme against a project’s saved one without keeping it: whether it would change anything, and what to look at first, such as text that is hard to read.',
      inputSchema: checkInput,
      annotations: readOnly,
    },
    async ({ projectId, theme }) =>
      answer(await operations.drafts.checkTheme({ projectId, theme })),
  );

  if (permissions.includes('drafts:write')) {
    server.registerTool(
      'propose_theme',
      {
        title: 'Propose a theme',
        description:
          'Proposes a theme for this person to review. It changes nothing by itself: they choose in Texivora what to take, and save it. Start from read_theme and send the whole theme with your changes. Tokens keep their ID, name and role and are never removed, because pages use them. A new token needs a name and ID of its own, such as tok_color_gold, and no role. Then give the person the address in reviewAt, which only they can open.',
        inputSchema: proposeInput,
        annotations: {
          readOnlyHint: false,
          destructiveHint: false,
          idempotentHint: false,
          openWorldHint: false,
        },
      },
      async ({ projectId, revision, theme }) =>
        answer(
          await operations.drafts.proposeTheme({ projectId, revision, theme }),
        ),
    );
  }

  return server;
}

/** Answers one verified request from an agent with these permissions. */
export function answerAgent(
  request: Request,
  operations: OperationCalls,
  permissions: AgentPermission[],
) {
  // Agents still speak the protocol from before 2026-07-28, so both are served.
  return createMcpHandler(() =>
    createAgentServer(operations, permissions),
  ).fetch(request);
}
