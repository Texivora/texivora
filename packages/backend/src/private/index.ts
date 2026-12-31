import { PlatformError } from '@texivora/kernel';

export type { PackCopy } from '../services/open-packs';
export { tendSiteDomains } from './domain-upkeep';
export { copyOpenPack } from './pack-copies';
export {
  dispatchSampleJobs,
  failSampleJob,
  failSampleJobItem,
  runAdaptiveSampleJob,
  runSampleJobBatch,
  runSampleJobItem,
} from './sample-jobs';
export {
  clearDrafts,
  clearUploads,
  clearWaitingCalls,
} from './storage-upkeep';

import { Cause, Effect, Exit } from 'effect';
import type { ConnectedAgent } from '../auth/agent-auth';
import type { BackendError } from '../errors';
import { createOperationLogger } from '../logging/logger';
import type { Operation } from '../operations/schema';
import { Execution } from '../services/execution';
import { handleFeedback, handleFeedbackFile } from './feedback';
import { handleFeedbackWebhook } from './feedback-webhook';
import {
  handleAgent,
  handleApplicationIcon,
  handleAssetRead,
  handleAssetUpload,
  handleAuth,
  handleDraftImage,
  handleFontRead,
  handlePluginFileRead,
  handlePluginFileUpload,
  handleReleaseExport,
  handleReleaseFile,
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

const genericMessage = 'Your request could not be completed. Please try again.';

/** The messages of an error and the errors that caused it, outermost first. */
function causeMessages(error: unknown) {
  const messages: string[] = [];

  for (
    let current = error;
    current instanceof Error && messages.length < 5;
    current = current.cause
  ) {
    if (!messages.includes(current.message)) {
      messages.push(current.message);
    }
  }

  return messages;
}

/**
 * The message a caller sees. Unexpected failures stay generic, because their
 * causes can hold internal details, unless `revealErrors` is set for local
 * development.
 */
function publicMessage(error: unknown, revealErrors: boolean) {
  if (error instanceof PlatformError) {
    return error.message;
  }

  if (!revealErrors) {
    return genericMessage;
  }

  const details = causeMessages(error).join(' Caused by: ');
  const hint = /no such (column|table)/i.test(details)
    ? ' The local database is missing a migration: run pnpm --filter @texivora/database db:migrate, or restart pnpm dev.'
    : '';

  return `${genericMessage} ${details}${hint}`;
}

type OperationRequest = {
  executionId: string;
  headers: Headers;
  agent?: ConnectedAgent;
};

export type PrivateBackendOptions = {
  /** Shows the cause of unexpected failures to callers. Only for local development. */
  revealErrors?: boolean;
  /** Keeps work running after a response is sent, as a Worker's `waitUntil`. */
  waitUntil?: (promise: Promise<unknown>) => void;
};

export function createPrivateBackend(
  environment: BackendEnvironment,
  { revealErrors = false, waitUntil }: PrivateBackendOptions = {},
) {
  async function run<A>(
    effect: Effect.Effect<A, BackendError, BackendServices>,
    execution: {
      id: string;
      headers: Headers;
      agent?: ConnectedAgent | undefined;
      logger: ReturnType<typeof createOperationLogger>;
    },
  ) {
    const exit = await Effect.runPromiseExit(
      effect.pipe(
        Effect.provide(
          createServices(environment, { ...execution, waitUntil }),
        ),
      ),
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
      agent: request.agent,
      logger,
    });

    if ('error' in result) {
      logger.fail(result.error);
      throw new Error(publicMessage(result.error, revealErrors));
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
        { message: publicMessage(result.error, revealErrors) },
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

  function operations(request: OperationRequest) {
    return createOperationCalls((definition, input) =>
      call(definition, input, request),
    );
  }

  return {
    operations,
    // Only POST: anything else gets 405.
    handleAgent: (request: Request, projectId?: string) =>
      respondByMethod(
        {
          POST:
            projectId === undefined ? 'agent.request' : 'agent_tool.request',
        },
        request,
        // The tools' operations are logged under the agent's own request.
        handleAgent(request, projectId, (agent, executionId) =>
          operations({
            executionId,
            headers: new Headers(),
            agent,
          }),
        ),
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
    // Only GET: anything else gets 405.
    handleReleaseExport: (
      request: Request,
      projectId: string,
      partId: string,
      releaseId: string,
    ) =>
      respondByMethod(
        { GET: 'project_release.export' },
        request,
        handleReleaseExport(projectId, partId, releaseId),
      ),
    // Only GET: anything else gets 405.
    handleReleaseFile: (
      request: Request,
      projectId: string,
      partId: string,
      releaseId: string,
      file: string,
    ) =>
      respondByMethod(
        { GET: 'project_release.file' },
        request,
        handleReleaseFile(projectId, partId, releaseId, file),
      ),
    handleAssetUpload: (request: Request, projectId: string) =>
      respondByMethod(
        { POST: 'project_asset.upload' },
        request,
        handleAssetUpload(request, projectId),
      ),
    handleDraftImage: (request: Request, projectId: string, draftId: string) =>
      respondByMethod(
        { POST: 'app_draft.upload_image' },
        request,
        handleDraftImage(request, projectId, draftId, (agent, effect) =>
          Effect.gen(function* () {
            const execution = yield* Execution;

            return yield* effect.pipe(
              // Services keep who asks, so the agent gets its own.
              Effect.provide(
                createServices(environment, { ...execution, agent }),
                { local: true },
              ),
            );
          }),
        ),
      ),
    // Only GET: anything else gets 405.
    handleAssetRead: (request: Request, projectId: string, assetId: string) =>
      respondByMethod(
        { GET: 'project_asset.read' },
        request,
        handleAssetRead(projectId, assetId),
      ),
    // Only GET: anything else gets 405.
    handleFontRead: (request: Request, projectId: string, file: string) =>
      respondByMethod(
        { GET: 'project_font.read' },
        request,
        handleFontRead(projectId, file),
      ),
    // Only POST: anything else gets 405.
    handlePluginFileUpload: (
      request: Request,
      projectId: string,
      plugin: string,
    ) =>
      respondByMethod(
        { POST: 'plugin_file.upload' },
        request,
        handlePluginFileUpload(request, projectId, plugin),
      ),
    // Only GET: anything else gets 405.
    handlePluginFileRead: (
      request: Request,
      file: Parameters<typeof handlePluginFileRead>[1],
    ) =>
      respondByMethod(
        { GET: 'plugin_file.read' },
        request,
        handlePluginFileRead(request, file),
      ),
    handleApplicationIcon: (request: Request, applicationId: string) =>
      respondByMethod(
        iconOperations,
        request,
        handleApplicationIcon(request, applicationId),
      ),
  };
}

export type { SampleSchedule } from '../services/adaptive-samples';
