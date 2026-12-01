import { env } from 'cloudflare:workers';
import { createServerOnlyFn } from '@tanstack/react-start';
import { setResponseHeader } from '@tanstack/react-start/server';
import type { z } from 'zod';
import { createOperationLogger, type Operation } from './logger';

const reportInvalidInput = createServerOnlyFn((operation: Operation) => {
  const executionId = crypto.randomUUID();
  setResponseHeader('x-execution-id', executionId);
  createOperationLogger(executionId, operation, {
    minimumLevel: env.LOG_LEVEL,
  }).invalidInput();
});

export function validateRequestInput<T>(
  operation: Operation,
  schema: z.ZodType<T>,
) {
  return (input: unknown) => {
    const result = schema.safeParse(input);

    if (!result.success) {
      reportInvalidInput(operation);
      throw new Error('Invalid request input.');
    }

    return result.data;
  };
}
