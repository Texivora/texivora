/** What to say when the agent's request in the address is too old to answer. */
export const agentRequestExpired =
  'This request has expired. Go back to your agent and connect again.';

/** Has a sign-in go on to the page that asks about the agent. */
export function withAgentRequest(request: string | undefined) {
  return request ? { oauth_query: request } : {};
}

export function AgentRequestNote() {
  return (
    <p className='text-sm text-muted-foreground'>
      An agent wants to connect to Texivora. You’ll choose whether to allow it
      after this.
    </p>
  );
}
