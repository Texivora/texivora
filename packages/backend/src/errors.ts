import type {
  AccessDeniedError,
  AuthenticationRequiredError,
  PayloadTooLargeError,
} from '@texivora/kernel';
import { Data } from 'effect';

// Failures of outside systems. Callers only ever see a generic message.
export class ConfigurationError extends Data.TaggedError('ConfigurationError')<{
  cause: unknown;
}> {}

export class DatabaseError extends Data.TaggedError('DatabaseError')<{
  cause: unknown;
}> {}

export class StorageError extends Data.TaggedError('StorageError')<{
  cause: unknown;
}> {}

export class EmailDeliveryError extends Data.TaggedError('EmailDeliveryError')<{
  cause: unknown;
}> {}

export class GitHubError extends Data.TaggedError('GitHubError')<{
  cause: unknown;
}> {}

export class AuthProviderError extends Data.TaggedError('AuthProviderError')<{
  cause: unknown;
}> {}

export class InvalidInputError extends Data.TaggedError('InvalidInputError')<{
  cause: unknown;
}> {}

export type BackendError =
  | AccessDeniedError
  | AuthenticationRequiredError
  | AuthProviderError
  | ConfigurationError
  | DatabaseError
  | EmailDeliveryError
  | GitHubError
  | InvalidInputError
  | PayloadTooLargeError
  | StorageError;
