import { Context } from 'effect';
import type { ConnectedAgent } from '../auth/agent-auth';
import type { createOperationLogger } from '../logging/logger';

// The request being handled. The ID links its logs and audit records.
export class Execution extends Context.Service<
  Execution,
  {
    id: string;
    headers: Headers;
    /**
     * The agent that makes the request, already verified. The request then
     * runs as the person who connected it, whatever its headers say.
     */
    agent?: ConnectedAgent | undefined;
    logger: Pick<
      ReturnType<typeof createOperationLogger>,
      'diagnostic' | 'domainsUnavailable'
    >;
    /**
     * Keeps work running after the response is sent, such as sending an
     * email the response must not wait for. Without it, the work is awaited.
     */
    waitUntil?: ((promise: Promise<unknown>) => void) | undefined;
  }
>()('@texivora/backend/Execution') {}
