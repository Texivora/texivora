import { PlatformError } from '@texivora/kernel';
import { Cause, Effect, Exit } from 'effect';
import type { BackendError } from '../errors';
import { createOperationLogger } from '../logging/logger';
import type { Operation } from '../operations/schema';
import { handleFeedback, handleFeedbackFile } from './feedback';
import { handleFeedbackWebhook } from './feedback-webhook';
import {
  handleApplicationIcon,
  handleAuth,
  handleWorkspaceImage,
} from './http';
import {
  createOperationCalls,
  type OperationDefinition,
} from './operations/calls';
import {
  type BackendEnvironment,
  type BackendServices,
  createServices,
} from './services';

export type {
  OperationAction,
  OperationCalls,
  OperationCategory,
  OperationInput,
} from './operations/calls';
export {
  parseOperationAction,
  parseOperationCategory,
} from './operations/validate';

const imageOperations = {
  GET: 'workspace_image.read',
  PUT: 'workspace_image.upload',
  DELETE: 'workspace_image.remove',
} as const;
const iconOperations = {
  GET: 'application_icon.read',
  POST: 'application_icon.refresh',
  PUT: 'application_icon.upload',
  DELETE: 'application_icon.remove',
} as const;

function publicMessage(error: unknown) {
  return error instanceof PlatformError
    ? error.message
    : 'Your request could not be completed. Please try again.';
}

type OperationRequest = { executionId: string; headers: Headers };

export function createPrivateBackend(environment: BackendEnvironment) {
  async function run<A>(
    effect: Effect.Effect<A, BackendError, BackendServices>,
    execution: {
      id: string;
      headers: Headers;
      logger: ReturnType<typeof createOperationLogger>;
    },
  ) {
    const exit = await Effect.runPromiseExit(
      effect.pipe(Effect.provide(createServices(environment, execution))),
    );

    return Exit.isSuccess(exit)
      ? { value: exit.value }
      : { error: Cause.squash(exit.cause) };
  }

  async function call(
    definition: OperationDefinition,
    input: unknown,
    request: OperationRequest,
  ) {
    const logger = createOperationLogger(
      request.executionId,
      definition.operation,
      { minimumLevel: environment.LOG_LEVEL },
    );
    const parsed = definition.input.safeParse(input);

    if (!parsed.success) {
      logger.invalidInput();
      throw new Error('Invalid request input.');
    }

    // Parsed by the definition's own schema just above.
    const result = await run(definition.run(parsed.data as never), {
      id: request.executionId,
      headers: request.headers,
      logger,
    });

    if ('error' in result) {
      logger.fail(result.error);
      throw new Error(publicMessage(result.error));
    }

    logger.complete();

    return result.value;
  }

  async function respond(
    operation: Operation,
    request: Request,
    effect: Effect.Effect<Response, BackendError, BackendServices>,
  ) {
    const id = crypto.randomUUID();
    const logger = createOperationLogger(id, operation, {
      minimumLevel: environment.LOG_LEVEL,
    });
    const result = await run(effect, { id, headers: request.headers, logger });

    if ('error' in result) {
      logger.fail(result.error);

      return Response.json(
        { message: publicMessage(result.error) },
        {
          status:
            result.error instanceof PlatformError ? result.error.status : 500,
          headers: { 'x-execution-id': id, 'cache-control': 'no-store' },
        },
      );
    }

    const response = result.value;
    const headers = new Headers(response.headers);
    headers.set('x-execution-id', id);
    logger.complete(response.status);

    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }

  // A HEAD request reaches the GET handler, and must never change anything.
  async function respondByMethod(
    methods: Record<string, Operation>,
    request: Request,
    effect: Effect.Effect<Response, BackendError, BackendServices>,
  ) {
    const operation = methods[request.method];

    return operation
      ? respond(operation, request, effect)
      : new Response(null, {
          status: 405,
          headers: { allow: Object.keys(methods).join(', ') },
        });
  }

  return {
    operations: (request: OperationRequest) =>
      createOperationCalls((definition, input) =>
        call(definition, input, request),
      ),
    handleAuth: (request: Request) =>
      respond('auth.request', request, handleAuth(request)),
    handleWorkspaceImage: (request: Request, workspaceId: string) =>
      respondByMethod(
        imageOperations,
        request,
        handleWorkspaceImage(request, workspaceId),
      ),
    handleFeedbackWebhook: (request: Request) =>
      respond('feedback.cleanup', request, handleFeedbackWebhook(request)),
    handleFeedback: (request: Request) =>
      respond('feedback.create', request, handleFeedback(request)),
    handleFeedbackFile: (request: Request, id: string, name: string) =>
      respond(
        'feedback_file.read',
        request,
        handleFeedbackFile(request, id, name),
      ),
    handleApplicationIcon: (request: Request, applicationId: string) =>
      respondByMethod(
        iconOperations,
        request,
        handleApplicationIcon(request, applicationId),
      ),
  };
}
