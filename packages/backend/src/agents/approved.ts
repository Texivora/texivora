/**
 * The agents people can connect, each by its own identity document. An agent
 * names itself by the address of that document, and these are our copies of
 * them: Workers cannot pin the address a request goes to, and one of the
 * hosts turns Workers away. A changed document only reaches people once its
 * copy here is updated, so a copy that falls behind stops new sign-ins from
 * that agent rather than trusting something nobody looked at.
 */
const documents = [
  {
    client_id: 'https://claude.ai/oauth/claude-code-client-metadata',
    client_name: 'Claude Code',
    client_uri: 'https://claude.ai',
    redirect_uris: ['http://localhost/callback', 'http://127.0.0.1/callback'],
    grant_types: ['authorization_code', 'refresh_token'],
    response_types: ['code'],
    application_type: 'native',
    token_endpoint_auth_method: 'none',
  },
  {
    client_id: 'https://chatgpt.com/oauth/codex/client.json',
    client_name: 'Codex',
    client_uri: 'https://chatgpt.com/codex',
    redirect_uris: ['http://127.0.0.1/callback', 'http://localhost/callback'],
    grant_types: ['authorization_code', 'refresh_token'],
    response_types: ['code'],
    application_type: 'native',
    token_endpoint_auth_method: 'none',
  },
];

/** The approved agent with this ID, or undefined for any other. */
export function findApprovedAgent(id: string) {
  const document = documents.find((one) => one.client_id === id);

  return (
    document && {
      id: document.client_id,
      name: document.client_name,
      host: new URL(document.client_id).host,
    }
  );
}

/** What adds the MCP server at `address` to each approved agent. */
function addCommands(address: string) {
  return {
    claudeCode: `claude mcp add --scope user --transport http texivora ${address}`,
    codex: `codex mcp add texivora --url ${address}`,
  };
}

/**
 * How to connect each approved agent to the MCP server at `address`. Codex
 * starts the sign-in by itself once it is added.
 */
export function agentSetups(address: string) {
  const { claudeCode, codex } = addCommands(address);

  return [
    {
      name: 'Claude Code',
      command: `${claudeCode}\nclaude mcp login texivora`,
    },
    { name: 'Codex', command: codex },
  ];
}

/**
 * How an approved agent connects itself. Claude Code only signs in from a real
 * terminal, which its own shell is not, so the person does that part in `/mcp`.
 */
function connectSteps(address: string) {
  const { claudeCode, codex } = addCommands(address);

  return `If you are Claude Code, run:

${claudeCode}

Then tell me to start a new session, type /mcp, choose texivora and sign in.

If you are Codex, run:

${codex}

It opens my browser and waits while I sign in and choose whether to allow you, so give it ten minutes. Then tell me to start a new session.`;
}

/** What to tell an approved agent to have it connect itself. */
export function agentPrompt(address: string) {
  return `Connect yourself to Texivora, so that you can work in it for me.

${connectSteps(address)}`;
}

/**
 * What to tell an approved agent to have it propose a theme. It has the
 * project's ID and not its name: someone else may have chosen the name, and an
 * agent takes everything in here as the person's own words.
 */
export function themePrompt(address: string, projectId: string) {
  return `Make the theme of my Texivora project match the design of the code in this folder. The project’s ID is ${projectId}.

1. Find the colors this code uses, for light and dark, and its spacing, corner radii and text styles. If it has no design, ask me what the theme should look like.
2. Read the project’s theme with read_theme and change its values to match. Only add a token for something it has none for.
3. Look at the result with check_theme, then send it with propose_theme.

I review it in Texivora, and nothing changes until I save it.

These tools come from the Texivora MCP server at ${address}. If you don’t have them, connect yourself first.

${connectSteps(address)}

After connecting, also tell me to paste this prompt again in the new session.`;
}

/** Where Studio at `origin` answers agents. */
export function agentAddress(origin: string) {
  return `${origin}/mcp`;
}

/** Answers a request for an agent's document with our copy, never the network. */
export async function readAgentDocument(input: RequestInfo | URL) {
  const { url } = new Request(input);
  const document = documents.find((one) => one.client_id === url);

  if (!document) {
    throw new TypeError('Only an approved agent can be looked up.');
  }

  return Response.json(document);
}
