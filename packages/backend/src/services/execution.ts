import { Context } from 'effect';
import type { createOperationLogger } from '../logging/logger';

// The request being handled. The ID links its logs and audit records.
export class Execution extends Context.Service<
  Execution,
  {
    id: string;
    headers: Headers;
    logger: Pick<ReturnType<typeof createOperationLogger>, 'diagnostic'>;
  }
>()('@texivora/backend/Execution') {}
