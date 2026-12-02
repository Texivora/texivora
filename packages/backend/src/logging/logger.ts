import { PlatformError } from '@texivora/kernel';

const operations = [
  'session.read',
  'auth.request',
  'workspaces.list',
  'workspace.save',
  'workspace.delete',
  'applications.list',
  'application.save',
  'invitation.read',
  'invitation.create',
  'invitation.accept',
  'application_access.list',
  'application_access.revoke',
  'workspace_image.read',
  'workspace_image.upload',
  'workspace_image.remove',
  'application_icon.read',
  'application_icon.refresh',
  'application_icon.upload',
  'application_icon.remove',
  'application_icon.select',
  'feedback_access.read',
  'feedback.create',
  'feedback.cleanup',
  'feedback_file.read',
  'server.unknown',
] as const;
export type Operation = (typeof operations)[number];
export type LogLevel = 'debug' | 'info' | 'warn' | 'error';
type Diagnostic =
  | 'email.delivery_failed'
  | 'workspace_image.cleanup_failed'
  | 'application_icon.cleanup_failed'
  | 'auth.provider_diagnostic'
  | 'database.cleanup_failed';
export type LogRecord = {
  timestamp: string;
  level: LogLevel;
  event: 'operation.completed' | 'operation.failed' | Diagnostic;
  executionId: string;
  operation: Operation;
  durationMs: number;
  status?: number;
  code?: string;
};
const ranks = { debug: 10, info: 20, warn: 30, error: 40 };

export function createOperationLogger(
  executionId: string,
  operation: Operation,
  options: {
    minimumLevel?: LogLevel | undefined;
    sink?: (record: LogRecord) => void;
  } = {},
) {
  const started = performance.now();
  const safeId =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      executionId,
    )
      ? executionId
      : crypto.randomUUID();
  const safeOperation = operations.includes(operation)
    ? operation
    : 'server.unknown';
  const minimum =
    options.minimumLevel && Object.hasOwn(ranks, options.minimumLevel)
      ? options.minimumLevel
      : 'info';

  function emit(
    level: LogLevel,
    event: LogRecord['event'],
    status?: number,
    code?: string,
  ) {
    if (ranks[level] < ranks[minimum]) {
      return;
    }

    const record: LogRecord = {
      timestamp: new Date().toISOString(),
      level,
      event,
      executionId: safeId,
      operation: safeOperation,
      durationMs: Math.round((performance.now() - started) * 100) / 100,
      ...(status === undefined ? {} : { status }),
      ...(code === undefined ? {} : { code }),
    };

    if (options.sink) {
      options.sink(record);
    } else {
      console[level](JSON.stringify(record));
    }
  }

  return {
    invalidInput() {
      emit('warn', 'operation.failed', 400, 'invalid_input');
    },
    complete(status = 200) {
      emit(
        status >= 500 ? 'error' : status >= 400 ? 'warn' : 'info',
        status >= 400 ? 'operation.failed' : 'operation.completed',
        status,
        status >= 400 ? 'http_error' : undefined,
      );
    },
    fail(error: unknown) {
      const status = error instanceof PlatformError ? error.status : 500;
      emit(
        status >= 500 ? 'error' : 'warn',
        'operation.failed',
        status,
        error instanceof PlatformError ? error.code : 'internal_error',
      );
    },
    diagnostic(event: Diagnostic, level: LogLevel = 'warn') {
      emit(level, event);
    },
  };
}
