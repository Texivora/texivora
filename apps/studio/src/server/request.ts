import '@tanstack/react-start/server-only';
import { env } from 'cloudflare:workers';
import { setResponseHeader } from '@tanstack/react-start/server';
import { PlatformError } from '@texivora/kernel';
import { createContext } from './context';
import { createOperationLogger, type Operation } from './logger';

export async function withServerContext<T>(
  operation: Operation,
  handler: (context: ReturnType<typeof createContext>) => Promise<T>,
) {
  const executionId = crypto.randomUUID();
  const logger = createOperationLogger(executionId, operation, {
    minimumLevel: env.LOG_LEVEL,
  });
  let context: ReturnType<typeof createContext> | undefined;
  setResponseHeader('x-execution-id', executionId);
  setResponseHeader('cache-control', 'private, no-store');

  try {
    context = createContext(executionId, operation);
    const result = await handler(context);
    logger.complete();

    return result;
  } catch (error) {
    logger.fail(error);
    throw new Error(
      error instanceof PlatformError
        ? error.message
        : 'Your request could not be completed. Please try again.',
    );
  } finally {
    try {
      await context?.close();
    } catch {
      logger.diagnostic('database.cleanup_failed', 'error');
    }
  }
}

export async function withHttpContext(
  operation: Operation,
  handler: (context: ReturnType<typeof createContext>) => Promise<Response>,
) {
  const executionId = crypto.randomUUID();
  const logger = createOperationLogger(executionId, operation, {
    minimumLevel: env.LOG_LEVEL,
  });
  let context: ReturnType<typeof createContext> | undefined;

  try {
    context = createContext(executionId, operation);
    const response = await handler(context);
    const headers = new Headers(response.headers);
    headers.set('x-execution-id', executionId);
    logger.complete(response.status);

    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  } catch (error) {
    logger.fail(error);
    const status = error instanceof PlatformError ? error.status : 500;

    return Response.json(
      {
        message:
          error instanceof PlatformError
            ? error.message
            : 'Your request could not be completed. Please try again.',
      },
      {
        status,
        headers: { 'x-execution-id': executionId, 'cache-control': 'no-store' },
      },
    );
  } finally {
    try {
      await context?.close();
    } catch {
      logger.diagnostic('database.cleanup_failed', 'error');
    }
  }
}
