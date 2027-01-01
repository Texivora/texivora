import { PlatformError } from '@texivora/kernel';
import { type Operation, parseOperation } from '../operations/schema';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';
type Diagnostic =
  | 'email.delivery_failed'
  | 'workspace_image.cleanup_failed'
  | 'application_icon.cleanup_failed'
  | 'project_asset.cleanup_failed'
  | 'project_asset.uses_unknown'
  | 'draft_image.cleanup_failed'
  | 'workspace_plugin.cleanup_failed'
  | 'auth.provider_diagnostic'
  | 'auth.password_reset'
  | 'database.cleanup_failed'
  | 'latex.failed'
  | 'plugin.install_failed'
  | 'screenshot.failed'
  | 'site.auto_publish_failed'
  | 'site.data_update_failed'
  | 'source_answer.failed'
  | 'site_domain.check_failed'
  | 'site_domain.unavailable';
/** A setting whose name a log can give. Its value is never logged. */
export type LoggedSetting =
  | 'CUSTOM_HOSTNAMES_ZONE_ID'
  | 'CUSTOM_HOSTNAMES_API_TOKEN'
  | 'CUSTOM_HOSTNAMES_TARGET';
export type LogRecord = {
  timestamp: string;
  level: LogLevel;
  event: 'operation.completed' | 'operation.failed' | Diagnostic;
  executionId: string;
  operation: Operation;
  durationMs: number;
  status?: number;
  code?: string;
  /** What kind of internal error it was, outermost first. */
  errorKinds?: string[];
  /** The settings a feature needs and does not have. */
  missingSettings?: LoggedSetting[];
};

/** Every kind of internal error a log can name. Anything else is `unknown`. */
const errorNames = new Set([
  'AuthProviderError',
  'ConfigurationError',
  'DatabaseError',
  'EmailDeliveryError',
  'GitHubError',
  'HostnameError',
  'InvalidOperatorError',
  'StorageError',
  'AbortError',
  'DataCloneError',
  'Error',
  'RangeError',
  'ReferenceError',
  'SyntaxError',
  'TimeoutError',
  'TypeError',
  'ZodError',
]);

/** SQLite's result codes for errors, from https://www.sqlite.org/rescode.html. */
const sqliteCodes = new Set([
  'SQLITE_ABORT',
  'SQLITE_AUTH',
  'SQLITE_BUSY',
  'SQLITE_CANTOPEN',
  'SQLITE_CONSTRAINT',
  'SQLITE_CORRUPT',
  'SQLITE_EMPTY',
  'SQLITE_ERROR',
  'SQLITE_FORMAT',
  'SQLITE_FULL',
  'SQLITE_INTERNAL',
  'SQLITE_INTERRUPT',
  'SQLITE_IOERR',
  'SQLITE_LOCKED',
  'SQLITE_MISMATCH',
  'SQLITE_MISUSE',
  'SQLITE_NOLFS',
  'SQLITE_NOMEM',
  'SQLITE_NOTADB',
  'SQLITE_NOTFOUND',
  'SQLITE_PERM',
  'SQLITE_PROTOCOL',
  'SQLITE_RANGE',
  'SQLITE_READONLY',
  'SQLITE_SCHEMA',
  'SQLITE_TOOBIG',
]);

/** A cause that never ends, or refers to itself, stops here. */
const maximumErrorKinds = 5;

/**
 * SQLite's result code, such as SQLITE_BUSY, at the end of D1's own message.
 * It says what failed without naming a table, column or value. Elsewhere in a
 * message it could be part of a value someone typed.
 */
const sqliteCode =
  /^D1_ERROR: .*: (SQLITE_[A-Z]+)(?: \(extended: SQLITE_[A-Z_]+\))?$/s;

function errorKind(error: Error) {
  const code = sqliteCode.exec(error.message)?.[1];

  if (code && sqliteCodes.has(code)) {
    return code;
  }

  return errorNames.has(error.name) ? error.name : 'unknown';
}

/**
 * The kinds of an internal error and of what caused it. Messages, stacks and
 * other properties can hold private details, so none is logged.
 */
function errorKinds(error: unknown) {
  const kinds: string[] = [];

  for (
    let current = error;
    current instanceof Error && kinds.length < maximumErrorKinds;
    current = current.cause
  ) {
    kinds.push(errorKind(current));
  }

  return kinds.length > 0 ? kinds : ['unknown'];
}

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
  const validOperation = parseOperation(operation);
  const minimum =
    options.minimumLevel && Object.hasOwn(ranks, options.minimumLevel)
      ? options.minimumLevel
      : 'info';

  function emit(
    level: LogLevel,
    event: LogRecord['event'],
    {
      status,
      code,
      errorKinds: kinds,
      missingSettings,
    }: {
      [Detail in 'status' | 'code' | 'errorKinds' | 'missingSettings']?:
        | LogRecord[Detail]
        | undefined;
    } = {},
  ) {
    if (ranks[level] < ranks[minimum]) {
      return;
    }

    const record: LogRecord = {
      timestamp: new Date().toISOString(),
      level,
      event,
      executionId: safeId,
      operation: validOperation,
      durationMs: Math.round((performance.now() - started) * 100) / 100,
      ...(status === undefined ? {} : { status }),
      ...(code === undefined ? {} : { code }),
      ...(kinds === undefined ? {} : { errorKinds: kinds }),
      ...(missingSettings === undefined ? {} : { missingSettings }),
    };

    if (options.sink) {
      options.sink(record);
    } else {
      console[level](JSON.stringify(record));
    }
  }

  return {
    invalidInput() {
      emit('warn', 'operation.failed', {
        status: 400,
        code: 'invalid_input',
      });
    },
    complete(status = 200) {
      emit(
        status >= 500 ? 'error' : status >= 400 ? 'warn' : 'info',
        status >= 400 ? 'operation.failed' : 'operation.completed',
        { status, ...(status >= 400 && { code: 'http_error' }) },
      );
    },
    fail(error: unknown) {
      if (error instanceof PlatformError) {
        emit(error.status >= 500 ? 'error' : 'warn', 'operation.failed', {
          status: error.status,
          code: error.code,
        });

        return;
      }

      emit('error', 'operation.failed', {
        status: 500,
        code: 'internal_error',
        errorKinds: errorKinds(error),
      });
    },
    diagnostic(event: Diagnostic, level: LogLevel = 'warn', status?: number) {
      emit(level, event, { status });
    },
    /** Why custom domains are not offered, which people are not told. */
    domainsUnavailable(missingSettings: LoggedSetting[]) {
      emit('warn', 'site_domain.unavailable', { missingSettings });
    },
  };
}
