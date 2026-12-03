import '@tanstack/react-start/server-only';
import { env } from 'cloudflare:workers';
import {
  getRequestHeaders,
  setResponseHeader,
} from '@tanstack/react-start/server';
import { createPrivateBackend } from '@texivora/backend/private';

export function getBackend() {
  return createPrivateBackend(env);
}

/** Operations for the current request: `getOperations().{category}.{action}(input)`. */
export function getOperations() {
  const executionId = crypto.randomUUID();
  setResponseHeader('x-execution-id', executionId);
  setResponseHeader('cache-control', 'private, no-store');

  return getBackend().operations({
    executionId,
    headers: getRequestHeaders(),
  });
}
