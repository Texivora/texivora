import '@tanstack/react-start/server-only';
import { env, waitUntil } from 'cloudflare:workers';
import {
  getRequestHeaders,
  setResponseHeader,
} from '@tanstack/react-start/server';
import { createPrivateBackend } from '@texivora/backend/private';
import { studioEnvironment } from './environment';

export function getBackend() {
  // Only the local dev server shows why an unexpected request failed.
  return createPrivateBackend(studioEnvironment(env), {
    revealErrors: import.meta.env.DEV,
    waitUntil,
  });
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

/**
 * The public address pattern of published sites, with `{slug}` for the site
 * address, or null where this Studio cannot publish: it has no sites Worker
 * address, or no sites bucket to store releases in.
 */
export function getSitesUrl() {
  if (!env.SITES) {
    return null;
  }

  return env.SITES_URL ?? null;
}
