import '@tanstack/react-start/server-only';
import { env } from 'cloudflare:workers';
import {
  getRequestHeaders,
  setResponseHeader,
} from '@tanstack/react-start/server';
import {
  createPrivateBackend,
  type OperationInput,
  type OperationName,
} from '@texivora/backend/private';

export function getBackend() {
  return createPrivateBackend(env);
}

export function callBackend<Name extends OperationName>(
  name: Name,
  input: OperationInput<Name>,
) {
  const executionId = crypto.randomUUID();
  setResponseHeader('x-execution-id', executionId);
  setResponseHeader('cache-control', 'private, no-store');

  return getBackend().call(name, input, {
    executionId,
    headers: getRequestHeaders(),
  });
}
